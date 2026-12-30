import { useState } from 'react';
import { Modal } from '../ui';
import { useAuth } from '../../auth/AuthContext';
import { logActivity } from '../../lib/activity';
import { saveSetting } from '../../lib/settings';
import { DEFAULT_LIMITS, type VitalLimits } from '../../lib/vitals';

type NumKey = Exclude<keyof VitalLimits, 'confirmedBy'>;
const ROWS: { label: string; low?: NumKey; high?: NumKey }[] = [
  { label: 'Temperature (°C)', low: 'tempLow', high: 'tempHigh' },
  { label: 'Respiratory rate (/min)', low: 'rrLow', high: 'rrHigh' },
  { label: 'Pulse rate (/min)', low: 'prLow', high: 'prHigh' },
  { label: 'BP, upper number', low: 'sysLow', high: 'sysHigh' },
  { label: 'BP, lower number', low: 'diaLow', high: 'diaHigh' },
  { label: 'Oxygen, SpO2 (%)', low: 'spo2Low' },
  { label: 'Blood sugar (mg/dL)', low: 'bsLow', high: 'bsHigh' },
  { label: 'BMI', low: 'bmiLow', high: 'bmiHigh' },
];

/** Administrators set what counts as normal. Anything outside is marked High or Low. */
export default function LimitsModal({ limits, onClose }: { limits: VitalLimits; onClose: () => void }) {
  const { profile } = useAuth();
  const [v, setV] = useState<Record<string, string>>(
    Object.fromEntries(ROWS.flatMap((r) => [r.low, r.high]).filter(Boolean).map((k) => [k!, String(limits[k!])])),
  );
  const [confirmedBy, setConfirmedBy] = useState(limits.confirmedBy);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function save() {
    if (!profile) return;
    const next = { ...DEFAULT_LIMITS, confirmedBy: confirmedBy.trim() };
    for (const r of ROWS) {
      for (const k of [r.low, r.high]) {
        if (!k) continue;
        const n = Number(v[k]);
        if (!(v[k] ?? '').trim() || !Number.isFinite(n) || n < 0) return setError(`${r.label}: enter a number.`);
        next[k] = n;
      }
      if (r.low && r.high && next[r.low] >= next[r.high]) return setError(`${r.label}: the lowest must be smaller than the highest.`);
    }
    setBusy(true);
    try {
      await saveSetting('vitalLimits', next);
      await logActivity(profile, 'Changed vital sign limits', confirmedBy.trim() ? `Confirmed by ${confirmedBy.trim()}` : 'Not yet confirmed');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save.');
      setBusy(false);
    }
  }

  return (
    <Modal title="Normal ranges" onClose={onClose}>
      <div className="form-stack">
        <p className="muted small-text">Values below the lowest or above the highest are marked in every vital signs screen and printout.</p>
        <div className="limits">
          <span className="muted small-text" />
          <span className="muted small-text">Lowest normal</span>
          <span className="muted small-text">Highest normal</span>
          {ROWS.map((r) => (
            <div key={r.label} className="limits-row">
              <span>{r.label}</span>
              {[r.low, r.high].map((k, i) =>
                k ? (
                  <input
                    key={k}
                    inputMode="decimal"
                    aria-label={`${r.label}, ${i === 0 ? 'lowest' : 'highest'} normal`}
                    value={v[k]}
                    onChange={(e) => setV({ ...v, [k]: e.target.value })}
                  />
                ) : (
                  <span key={i} className="muted">
                    100
                  </span>
                ),
              )}
            </div>
          ))}
        </div>
        <label className="field">
          <span>Confirmed by (nurse or doctor)</span>
          <input value={confirmedBy} onChange={(e) => setConfirmedBy(e.target.value)} placeholder="Leave blank until confirmed" />
        </label>
        {error && <div className="error">{error}</div>}
        <div className="form-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" onClick={() => void save()} disabled={busy}>
            {busy ? 'Saving…' : 'Save ranges'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
