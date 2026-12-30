import { useRef } from 'react';
import { Camera, X } from 'lucide-react';
import { Field } from './ui';
import { ChipGroup, toggleIn } from './form';
import { compressImage } from '../lib/image';
import { ageOn } from '../lib/ageCheck';
import { placeText } from '../lib/dorms';
import BedPicker from './BedPicker';
import { CONCERNS, concernTrack } from '../lib/concerns';
import { ageFrom } from '../lib/intakeSchema';
import { useAuth } from '../auth/AuthContext';
import AgeCheck from './AgeCheck';
import { TRACK_LABELS, type Bunk, type Resident, type StaffUser, type Track } from '../types';

export interface BasicsValue {
  fullName: string;
  birthDate: string;
  sex: string;
  tracks: Track[];
  concerns: string[];
  otherConcern: string;
  admissionDate: string;
  room: string;
  bunk: Bunk | '';
  dormId?: string;
  bedId?: string;
  bedLabel?: string;
  caseholderId: string;
  photo: string | null;
  /** Parent or guardian consent, needed under 18. */
  consent?: { name: string; confirmed: boolean };
  /** An administrator approved an age outside 16 to 60. */
  exception?: boolean;
}

interface Props {
  value: BasicsValue;
  onChange: (v: BasicsValue) => void;
  staff: StaffUser[];
  /** When editing an existing resident the admission date stays fixed. */
  lockAdmissionDate?: boolean;
  /** Everyone's beds, to show which are taken. Leave out when editing: moves happen on the Dorms page. */
  residents?: Resident[];
  /** Hide the photo, name, birth date and sex (used when only the program details change). */
  hideIdentity?: boolean;
}

/** The fields of the admission form. Shared by the new-admission page and the edit window. */
export default function BasicsFields({ value, onChange, staff, residents, lockAdmissionDate, hideIdentity }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const { profile } = useAuth();
  const set = <K extends keyof BasicsValue>(k: K, v: BasicsValue[K]) => onChange({ ...value, [k]: v });
  const caseholders = staff.filter((s) => s.active && (s.role === 'caseholder' || s.role === 'admin'));
  const age = ageFrom(value.birthDate);

  async function pickPhoto(file?: File) {
    if (!file) return;
    try {
      set('photo', await compressImage(file, 360, 0.7));
    } catch {
      window.alert('That photo could not be read. Try another one.');
    }
  }

  const toggleConcern = (label: string) => {
    const on = value.concerns.includes(label);
    const next = { ...value, concerns: toggleIn(value.concerns, label) };
    const t = concernTrack(label);
    if (!on && t && !value.tracks.includes(t)) next.tracks = [...value.tracks, t];
    onChange(next);
  };

  const toggleTrack = (t: Track) =>
    set('tracks', value.tracks.includes(t) ? value.tracks.filter((x) => x !== t) : [...value.tracks, t]);

  return (
    <div className="form-grid">
      {!hideIdentity && (
        <>
      <div className="full photo-row">
        <div className="photo-box">
          {value.photo ? (
            <img src={value.photo} alt="Admission photo" />
          ) : (
            <span className="photo-empty" aria-hidden>
              <Camera size={26} />
            </span>
          )}
        </div>
        <div className="photo-actions">
          <strong>Admission photo</strong>
          <span className="muted small-text">A clear, recent photo of the resident. It is also counted in the requirements.</span>
          <div className="photo-buttons">
            <button type="button" className="btn small" onClick={() => fileRef.current?.click()}>
              <Camera size={14} aria-hidden /> {value.photo ? 'Retake or change' : 'Take or choose photo'}
            </button>
            {value.photo && (
              <button type="button" className="btn small" onClick={() => set('photo', null)}>
                <X size={14} aria-hidden /> Remove
              </button>
            )}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              void pickPhoto(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </div>
      </div>

      <Field label="Full name *">
        <input value={value.fullName} onChange={(e) => set('fullName', e.target.value)} required autoComplete="off" />
      </Field>
      <Field label={age ? `Birth date (age ${age})` : 'Birth date'}>
        <input type="date" value={value.birthDate} onChange={(e) => set('birthDate', e.target.value)} />
      </Field>
      <Field label="Sex">
        <select value={value.sex} onChange={(e) => set('sex', e.target.value)}>
          <option>Male</option>
          <option>Female</option>
          <option>Other</option>
        </select>
      </Field>
      <AgeCheck value={value} onChange={onChange} isAdmin={profile?.role === 'admin'} />
        </>
      )}
      <Field label={hideIdentity ? "Start date of the new program *" : "Admission date *"}>
        <input
          type="date"
          value={value.admissionDate}
          onChange={(e) => set('admissionDate', e.target.value)}
          disabled={lockAdmissionDate}
          required
        />
      </Field>

      <div className="full">
        <fieldset className="plain">
          <legend>Program track * (choose every one that applies)</legend>
          <div className="track-grid">
            {(Object.keys(TRACK_LABELS) as Track[]).map((t) => {
              const on = value.tracks.includes(t);
              return (
                <label key={t} className={on ? 'track-card on' : 'track-card'}>
                  <input type="checkbox" checked={on} onChange={() => toggleTrack(t)} />
                  <span>{TRACK_LABELS[t]}</span>
                </label>
              );
            })}
          </div>
        </fieldset>
      </div>

      <div className="full">
        <fieldset className="plain">
          <legend>Addiction / concern (choose every one that applies)</legend>
          <ChipGroup
            legend="Addiction or concern"
            options={CONCERNS.map((c) => c.label)}
            selected={value.concerns}
            onToggle={toggleConcern}
          />
        </fieldset>
      </div>
      <div className="full">
        <Field label="Other concern (optional)">
          <input
            value={value.otherConcern}
            onChange={(e) => set('otherConcern', e.target.value)}
            placeholder="Anything not in the list"
          />
        </Field>
      </div>

      {residents ? (
        <BedPicker
          value={value}
          onChange={(p) => onChange({ ...value, ...p })}
          residents={residents}
          person={{ sex: value.sex, age: ageOn(value.birthDate), onMeds: false }}
        />
      ) : (
        <div className="info">
          <small>Dorm and bed</small>
          <strong>{placeText(value) || 'No bed yet'}</strong>
          <small>Use the Dorms page to move this resident, so the move is kept in the history.</small>
        </div>
      )}

      <Field label="Caseholder">
        <select value={value.caseholderId} onChange={(e) => set('caseholderId', e.target.value)}>
          <option value="">Unassigned</option>
          {caseholders.map((s) => (
            <option key={s.uid} value={s.uid}>
              {s.name}
            </option>
          ))}
        </select>
      </Field>
    </div>
  );
}
