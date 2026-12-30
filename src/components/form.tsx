import type { ReactNode } from 'react';
import { Field } from './ui';

/** A labelled single-line input that edits one string. */
export function TextInput({
  label,
  value,
  onChange,
  type = 'text',
  placeholder,
  full,
  disabled,
  list,
  inputMode,
}: {
  label: string;
  value?: string;
  onChange: (v: string) => void;
  type?: string;
  placeholder?: string;
  full?: boolean;
  disabled?: boolean;
  list?: string;
  inputMode?: 'text' | 'numeric' | 'decimal' | 'tel';
}) {
  return (
    <div className={full ? 'full' : undefined}>
      <Field label={label}>
        <input
          type={type}
          value={value ?? ''}
          placeholder={placeholder}
          disabled={disabled}
          list={list}
          inputMode={inputMode}
          onChange={(e) => onChange(e.target.value)}
        />
      </Field>
    </div>
  );
}

export function TextArea({
  label,
  value,
  onChange,
  rows = 3,
  full = true,
  disabled,
}: {
  label: string;
  value?: string;
  onChange: (v: string) => void;
  rows?: number;
  full?: boolean;
  disabled?: boolean;
}) {
  return (
    <div className={full ? 'full' : undefined}>
      <Field label={label}>
        <textarea rows={rows} value={value ?? ''} disabled={disabled} onChange={(e) => onChange(e.target.value)} />
      </Field>
    </div>
  );
}

/** Tap-to-select chips. Each chip is a real checkbox, so it works with a keyboard and screen readers. */
export function ChipGroup({
  options,
  selected,
  onToggle,
  disabled,
  legend,
}: {
  options: string[];
  selected: string[];
  onToggle: (option: string) => void;
  disabled?: boolean;
  legend?: string;
}) {
  return (
    <div className="chip-group" role="group" aria-label={legend}>
      {options.map((o) => {
        const on = selected.includes(o);
        return (
          <label key={o} className={on ? 'chip-check on' : 'chip-check'}>
            <input type="checkbox" checked={on} disabled={disabled} onChange={() => onToggle(o)} />
            <span>{o}</span>
          </label>
        );
      })}
    </div>
  );
}

export const toggleIn = (list: string[] | undefined, v: string) =>
  (list ?? []).includes(v) ? (list ?? []).filter((x) => x !== v) : [...(list ?? []), v];

export function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="form-section">
      <h3>{title}</h3>
      {hint && <p className="muted small-text">{hint}</p>}
      {children}
    </section>
  );
}
