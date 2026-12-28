import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  updateProfile,
} from 'firebase/auth';
import { doc, setDoc } from 'firebase/firestore';
import { AlertCircle, ArrowLeft, ArrowRight, CheckCircle2, ChevronLeft, ChevronRight, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { auth, db } from '../firebase';
import type { StaffUser } from '../types';
import { LOGO_URL } from '../lib/assets';

type Mode = 'login' | 'register';

// Messages that rotate on the panel. All three describe things the system already does.
const MESSAGES = [
  { title: "Every resident's record in one place", text: 'Profiles, timelines and notes, ready when your team needs them.' },
  { title: 'Never miss a milestone', text: 'Alerts show what is due or overdue for each caseholder.' },
  { title: 'Log visitors in seconds', text: 'Sign visitors in with a photo and see who is on site today.' },
];
const ROTATE_MS = 7000;

// Turns Firebase error codes into sentences a staff member can act on.
function friendlyError(err: unknown): string {
  const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code: unknown }).code) : '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Email or password is incorrect.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in instead.';
    case 'auth/weak-password':
      return 'Use a password with at least 6 characters.';
    case 'auth/invalid-email':
      return 'That email address does not look right.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Wait a few minutes and try again.';
    case 'auth/network-request-failed':
      return 'Cannot reach the server. Check your internet connection (or that the emulator is running).';
    case 'auth/api-key-not-valid.-please-pass-a-valid-api-key.':
      return 'Firebase is not set up yet. Check your .env file and restart the dev server.';
  }
  return err instanceof Error ? err.message.replace('Firebase: ', '') : 'Something went wrong.';
}

function PasswordField({
  label,
  value,
  onChange,
  autoComplete,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete: string;
}) {
  const id = useId();
  const [show, setShow] = useState(false);
  const [caps, setCaps] = useState(false);
  const checkCaps = (e: React.KeyboardEvent<HTMLInputElement>) => setCaps(e.getModifierState('CapsLock'));
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="pw">
        <input
          id={id}
          type={show ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={checkCaps}
          onKeyUp={checkCaps}
          onBlur={() => setCaps(false)}
          autoComplete={autoComplete}
          minLength={6}
          required
        />
        <button
          type="button"
          className="icon-btn"
          onClick={() => setShow((s) => !s)}
          aria-label={show ? 'Hide password' : 'Show password'}
          aria-pressed={show}
        >
          {show ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
        </button>
      </div>
      <div className="caps-hint" role="status" aria-live="polite">
        {caps && (
          <>
            <AlertCircle size={14} aria-hidden /> Caps Lock is on
          </>
        )}
      </div>
    </div>
  );
}

function TextField({
  label,
  value,
  onChange,
  type = 'text',
  autoComplete,
  inputRef,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  autoComplete?: string;
  inputRef?: React.Ref<HTMLInputElement>;
}) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        ref={inputRef}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        required
      />
    </div>
  );
}

export default function Login() {
  const [mode, setMode] = useState<Mode>('login');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const [slide, setSlide] = useState(0);
  const [paused, setPaused] = useState(false);

  // Rotate the panel message. Stops on hover/focus, and never auto-rotates for people who prefer reduced motion.
  useEffect(() => {
    if (paused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = window.setInterval(() => setSlide((i) => (i + 1) % MESSAGES.length), ROTATE_MS);
    return () => window.clearInterval(t);
  }, [paused]);

  const loginFirst = useRef<HTMLInputElement>(null);
  const registerFirst = useRef<HTMLInputElement>(null);
  const prevMode = useRef<Mode>('login');

  // After the panel slides, move the cursor to the first field of the form that appeared.
  useEffect(() => {
    if (prevMode.current === mode) return; // not a switch (also keeps dev StrictMode and production identical)
    prevMode.current = mode;
    const t = window.setTimeout(() => (mode === 'login' ? loginFirst : registerFirst).current?.focus(), 450);
    return () => window.clearTimeout(t);
  }, [mode]);

  function switchTo(next: Mode) {
    setMode(next);
    setError('');
    setNotice('');
  }

  async function onLogin(e: FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      await signInWithEmailAndPassword(auth, loginEmail.trim(), loginPassword);
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  async function onRegister(e: FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const name = regName.trim();
      if (!name) throw new Error('Please enter your full name.');
      const cred = await createUserWithEmailAndPassword(auth, regEmail.trim(), regPassword);
      await updateProfile(cred.user, { displayName: name });
      // New accounts start with the lowest role and switched off. An administrator approves them in
      // "Staff & access" before they can see any resident data.
      const profile: StaffUser = {
        uid: cred.user.uid,
        name,
        email: regEmail.trim(),
        role: 'houseStaff',
        active: false,
        pending: true,
      };
      await setDoc(doc(db, 'users', cred.user.uid), profile);
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  async function onForgot() {
    setError('');
    setNotice('');
    if (!loginEmail.trim()) {
      setError('Type your email above first, then choose "Forgot password".');
      return;
    }
    try {
      await sendPasswordResetEmail(auth, loginEmail.trim());
      // Same message whether or not the account exists, so the form cannot be used to probe for emails.
      setNotice('If that email has an account, a password reset link is on its way.');
    } catch (err) {
      setError(friendlyError(err));
    }
  }

  const feedback = (
    <>
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      {notice && (
        <div className="notice success" role="status">
          <CheckCircle2 size={16} aria-hidden />
          <span>{notice}</span>
        </div>
      )}
    </>
  );

  return (
    <div className="auth-wrap">
      <div className="auth-card" data-mode={mode}>
        {/* Faint bridge arcs under the form, on whichever side the form is */}
        <svg className="card-arcs" viewBox="0 0 400 360" preserveAspectRatio="none" aria-hidden>
          <g fill="none" stroke="#c2410c" strokeOpacity="0.1" strokeWidth="1.5" vectorEffect="non-scaling-stroke">
            <path d="M-20 380C60 230 180 200 260 300C310 220 380 230 430 300" vectorEffect="non-scaling-stroke" />
            <path d="M-20 420C70 280 190 250 260 340C320 270 390 280 440 340" vectorEffect="non-scaling-stroke" />
          </g>
        </svg>
        {/* Sign in: left */}
        <form
          className={`auth-form login ${mode === 'login' ? 'active' : 'inactive'}`}
          onSubmit={onLogin}
          aria-hidden={mode !== 'login'}
          aria-label="Staff sign in"
        >
          <img src={LOGO_URL} alt="Bridges of Hope Bulacan" className="auth-logo-mobile" />
          <div>
            <h1 className="auth-title">Staff sign in</h1>
            <p className="muted">Authorized staff only. All actions are logged.</p>
          </div>
          <TextField
            label="Email"
            type="email"
            value={loginEmail}
            onChange={setLoginEmail}
            autoComplete="username"
            inputRef={loginFirst}
          />
          <PasswordField label="Password" value={loginPassword} onChange={setLoginPassword} autoComplete="current-password" />
          <button type="button" className="auth-forgot" onClick={onForgot}>
            Forgot password?
          </button>
          {mode === 'login' && feedback}
          <button className="btn primary block" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
          <button type="button" className="link-btn auth-switch-inline" onClick={() => switchTo('register')}>
            New staff? Create an account
          </button>
        </form>

        {/* Sign up: right */}
        <form
          className={`auth-form register ${mode === 'register' ? 'active' : 'inactive'}`}
          onSubmit={onRegister}
          aria-hidden={mode !== 'register'}
          aria-label="Create staff account"
        >
          <img src={LOGO_URL} alt="Bridges of Hope Bulacan" className="auth-logo-mobile" />
          <div>
            <h1 className="auth-title">Create staff account</h1>
            <p className="muted">New accounts start as House Staff. The administrator sets your final role.</p>
          </div>
          <TextField label="Full name" value={regName} onChange={setRegName} autoComplete="name" inputRef={registerFirst} />
          <TextField label="Email" type="email" value={regEmail} onChange={setRegEmail} autoComplete="email" />
          <PasswordField label="Password (6+ characters)" value={regPassword} onChange={setRegPassword} autoComplete="new-password" />
          {mode === 'register' && feedback}
          <button className="btn primary block" disabled={busy}>
            {busy ? 'Creating account…' : 'Create account'}
          </button>
          <button type="button" className="link-btn auth-switch-inline" onClick={() => switchTo('login')}>
            Already have an account? Sign in
          </button>
        </form>

        {/* The logo panel slides to whichever side the form is NOT on */}
        <div
          className="auth-panel"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onFocus={() => setPaused(true)}
          onBlur={() => setPaused(false)}
        >
          <svg className="sun-scene" viewBox="0 134 400 166" preserveAspectRatio="xMidYMax slice" aria-hidden>
            <defs>
              <radialGradient id="bh-glow" cx="50%" cy="100%" r="60%">
                <stop offset="0" stopColor="#fbbf6a" stopOpacity="0.75" />
                <stop offset="1" stopColor="#fbbf6a" stopOpacity="0" />
              </radialGradient>
            </defs>
            <rect className="sun-glow" y="134" width="400" height="166" fill="url(#bh-glow)" />
            <g className="sun-rise">
              <g stroke="#fde2b8" strokeOpacity="0.55" strokeWidth="2" strokeLinecap="round">
                <path d="M160 154l-6-7M240 154l6-7M122 180l-13-5M278 180l13-5" />
              </g>
              <circle cx="200" cy="215" r="62" fill="#fbbf6a" />
              <circle cx="200" cy="215" r="62" fill="none" stroke="#fff" strokeOpacity="0.35" strokeWidth="6" />
            </g>
            <path d="M-10 300V232C60 150 140 150 200 214C260 150 340 150 410 232V300Z" fill="#7c2d12" fillOpacity="0.92" />
            <path d="M-10 300V252C70 190 140 192 200 244C260 192 330 190 410 252V300Z" fill="#5f2209" />
            <g stroke="#fde2b8" strokeOpacity="0.5" strokeWidth="2">
              <path d="M60 206v40M100 184v62M150 176v70M250 176v70M300 184v62M340 206v40" />
            </g>
            <path d="M-10 222 Q60 140 130 170 T200 214 T270 170 T410 222" fill="none" stroke="#fde2b8" strokeOpacity="0.6" strokeWidth="2.5" />
          </svg>
          <div className="auth-logo-badge">
            <img src={LOGO_URL} alt="Bridges of Hope Bulacan" />
          </div>
          <div className="auth-copy" key={slide}>
            <h2>{MESSAGES[slide].title}</h2>
            <p>{MESSAGES[slide].text}</p>
          </div>
          <div className="auth-rot">
            <button type="button" onClick={() => setSlide((i) => (i + MESSAGES.length - 1) % MESSAGES.length)} aria-label="Previous message">
              <ChevronLeft size={16} aria-hidden />
            </button>
            <div className="auth-dots" aria-hidden>
              {MESSAGES.map((_, i) => (
                <i key={i} className={i === slide ? 'on' : ''} />
              ))}
            </div>
            <button type="button" onClick={() => setSlide((i) => (i + 1) % MESSAGES.length)} aria-label="Next message">
              <ChevronRight size={16} aria-hidden />
            </button>
          </div>
          <button
            type="button"
            className="btn auth-switch"
            onClick={() => switchTo(mode === 'login' ? 'register' : 'login')}
          >
            {mode === 'login' ? (
              <>
                Create an account <ArrowRight size={16} aria-hidden />
              </>
            ) : (
              <>
                <ArrowLeft size={16} aria-hidden /> Back to sign in
              </>
            )}
          </button>
        </div>
      </div>
      <div className="auth-foot">
        <p className="auth-foot-main">
          <ShieldCheck size={15} aria-hidden /> Secure staff sign-in · Protected under the Data Privacy Act
        </p>
        <p className="auth-foot-sub">Need access? Ask your administrator.</p>
      </div>
    </div>
  );
}
