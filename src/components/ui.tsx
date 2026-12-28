import type { ReactNode } from 'react';
import { X, type LucideIcon } from 'lucide-react';

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="page-header">
      <div>
        <h1>{title}</h1>
        {subtitle && <p className="muted">{subtitle}</p>}
      </div>
      {actions && <div className="actions">{actions}</div>}
    </div>
  );
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} aria-hidden />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}

export type Tone = 'danger' | 'warning' | 'success' | 'info' | 'brand' | 'neutral';

// Status is always icon + text, never colour alone.
export function Badge({ tone, icon: Icon, children }: { tone: Tone; icon?: LucideIcon; children: ReactNode }) {
  return (
    <span className={`tag ${tone}`}>
      {Icon && <Icon size={12} strokeWidth={2.4} aria-hidden />}
      {children}
    </span>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  text,
  actions,
  tone = 'brand',
}: {
  icon: LucideIcon;
  title: string;
  text?: string;
  actions?: ReactNode;
  tone?: 'brand' | 'success';
}) {
  return (
    <div className="empty-state">
      <span className={`empty-icon ${tone}`}>
        <Icon size={22} aria-hidden />
      </span>
      <strong>{title}</strong>
      {text && <p>{text}</p>}
      {actions && <div className="empty-actions">{actions}</div>}
    </div>
  );
}

export function Empty({ text }: { text: string }) {
  return <div className="empty">{text}</div>;
}

export function Spinner() {
  return (
    <div className="empty" role="status">
      Loading…
    </div>
  );
}
