import type { ConditionDef } from '../../lib/intakeSchema';
import type { ConditionEntry } from '../../types';

interface Props {
  defs: ConditionDef[];
  value: Record<string, ConditionEntry> | undefined;
  onChange: (next: Record<string, ConditionEntry>) => void;
  legend: string;
  disabled?: boolean;
}

/** The paper's tick-box list of conditions, as tap-to-select chips with details where the paper asks for them. */
export default function ConditionGrid({ defs, value = {}, onChange, legend, disabled }: Props) {
  const toggle = (def: ConditionDef) => {
    const next = { ...value };
    if (next[def.key]) delete next[def.key];
    else next[def.key] = {};
    onChange(next);
  };
  const patch = (key: string, p: Partial<ConditionEntry>) => onChange({ ...value, [key]: { ...value[key], ...p } });
  const selectedWithDetail = defs.filter((d) => value[d.key] && (d.meds || d.specify));

  return (
    <div>
      <div className="chip-group" role="group" aria-label={legend}>
        {defs.map((d) => {
          const on = !!value[d.key];
          return (
            <label key={d.key} className={on ? 'chip-check on' : 'chip-check'}>
              <input type="checkbox" checked={on} disabled={disabled} onChange={() => toggle(d)} />
              <span>{d.label}</span>
            </label>
          );
        })}
      </div>
      {selectedWithDetail.length > 0 && (
        <div className="condition-details">
          {selectedWithDetail.map((d) => (
            <div key={d.key} className="condition-detail">
              <strong>{d.label}</strong>
              {d.meds && (
                <label className="check-row">
                  <input
                    type="checkbox"
                    checked={!!value[d.key]?.meds}
                    disabled={disabled}
                    onChange={(e) => patch(d.key, { meds: e.target.checked })}
                  />
                  Takes medication for this
                </label>
              )}
              {d.specify && (
                <input
                  aria-label={`${d.label}: please specify`}
                  placeholder="Please specify"
                  value={value[d.key]?.note ?? ''}
                  disabled={disabled}
                  onChange={(e) => patch(d.key, { note: e.target.value })}
                />
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
