import { ChevronLeft, ChevronRight } from 'lucide-react';
import { addMonths, monthLabel, monthOf, today } from '../lib/dates';

export default function MonthNav({ month, onChange, allowFuture }: { month: string; onChange: (m: string) => void; allowFuture?: boolean }) {
  const now = monthOf(today());
  return (
    <div className="month-nav">
      <button type="button" className="icon-btn" aria-label="Previous month" onClick={() => onChange(addMonths(month, -1))}>
        <ChevronLeft size={18} aria-hidden />
      </button>
      <strong aria-live="polite">{monthLabel(month)}</strong>
      <button
        type="button"
        className="icon-btn"
        aria-label="Next month"
        disabled={!allowFuture && month >= now}
        onClick={() => onChange(addMonths(month, 1))}
      >
        <ChevronRight size={18} aria-hidden />
      </button>
      {month !== now && (
        <button type="button" className="btn small" onClick={() => onChange(now)}>
          This month
        </button>
      )}
    </div>
  );
}
