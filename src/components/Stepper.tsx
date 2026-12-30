import { Check } from 'lucide-react';

export interface Step {
  key: string;
  label: string;
  done?: boolean;
}

/** Step bar for the admission flow and the intake form. Every step can be opened at any time. */
export function Stepper({ steps, current, onSelect }: { steps: Step[]; current: string; onSelect?: (key: string) => void }) {
  return (
    <ol className="stepper" aria-label="Steps">
      {steps.map((s, i) => {
        const active = s.key === current;
        return (
          <li key={s.key} className={`step${active ? ' active' : ''}${s.done ? ' done' : ''}`}>
            <button type="button" onClick={() => onSelect?.(s.key)} aria-current={active ? 'step' : undefined} disabled={!onSelect}>
              <span className="step-dot" aria-hidden>
                {s.done ? <Check size={14} strokeWidth={3} /> : i + 1}
              </span>
              <span className="step-label">
                {s.label}
                {s.done && <span className="sr-only"> (done)</span>}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
