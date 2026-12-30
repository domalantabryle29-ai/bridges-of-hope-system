import { useState } from 'react';
import { readAmount } from '../../lib/billing';

/** Amount field that accepts "35,000" and reports a number. Goes red while the text is not an amount. */
export default function AmountInput({
  value,
  onChange,
  label,
  disabled,
}: {
  value: number;
  onChange: (n: number) => void;
  label: string;
  disabled?: boolean;
}) {
  const [text, setText] = useState<string | null>(null);
  const shown = text ?? (value ? value.toLocaleString('en-PH', { maximumFractionDigits: 2 }) : '');
  const bad = readAmount(shown) === null;
  return (
    <input
      className="amount"
      inputMode="decimal"
      aria-label={label}
      aria-invalid={bad}
      placeholder="0"
      disabled={disabled}
      value={shown}
      onChange={(e) => {
        setText(e.target.value);
        const n = readAmount(e.target.value);
        if (n !== null) onChange(n);
      }}
      onBlur={() => setText(null)}
    />
  );
}
