import { ShieldAlert } from 'lucide-react';
import { Field } from './ui';
import { ADULT_AGE, MAX_AGE, MIN_AGE, ageInfo } from '../lib/ageCheck';
import type { BasicsValue } from './BasicsFields';

/** Shows the age rules under the birth date: range 16 to 60, and guardian consent under 18. */
export default function AgeCheck({
  value,
  onChange,
  isAdmin,
}: {
  value: BasicsValue;
  onChange: (v: BasicsValue) => void;
  isAdmin: boolean;
}) {
  const info = ageInfo(value.birthDate, value.admissionDate);
  if (info.age === null) {
    return value.birthDate ? (
      <div className="notice warn full" role="status">
        <span>The birth date looks wrong. Please check it.</span>
      </div>
    ) : null;
  }
  if (!info.outOfRange && !info.needsConsent) return null;
  const consent = value.consent ?? { name: '', confirmed: false };

  return (
    <div className="full age-check">
      {info.outOfRange && (
        <div className="notice warn" role="status">
          <ShieldAlert size={18} aria-hidden />
          <span>
            Age {info.age} is outside the admission range of {MIN_AGE} to {MAX_AGE}.{' '}
            {isAdmin ? (
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={!!value.exception}
                  onChange={(e) => onChange({ ...value, exception: e.target.checked })}
                />
                I approve this exception as administrator
              </label>
            ) : (
              'Only an administrator can approve an exception. Ask an administrator to admit this resident.'
            )}
          </span>
        </div>
      )}
      {info.needsConsent && (
        <fieldset className="plain consent-box">
          <legend>
            Under {ADULT_AGE}: parent or guardian consent
          </legend>
          <Field label="Name of the parent or guardian who consented *">
            <input value={consent.name} onChange={(e) => onChange({ ...value, consent: { ...consent, name: e.target.value } })} />
          </Field>
          <label className="check-row">
            <input
              type="checkbox"
              checked={consent.confirmed}
              onChange={(e) => onChange({ ...value, consent: { ...consent, confirmed: e.target.checked } })}
            />
            Written consent was given and is on file
          </label>
        </fieldset>
      )}
    </div>
  );
}
