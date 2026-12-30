import { Link } from 'react-router-dom';
import { AlertTriangle, CalendarDays, ChevronRight, Clock, Flag, Package, ReceiptText, type LucideIcon } from 'lucide-react';
import { Badge, type Tone } from './ui';
import type { AlertItem } from '../types';

export const ALERT_KIND: Record<AlertItem['kind'], { label: string; tone: Tone; Icon: LucideIcon }> = {
  overdue: { label: 'Overdue', tone: 'danger', Icon: AlertTriangle },
  dueSoon: { label: 'Due soon', tone: 'warning', Icon: Clock },
  redFlag: { label: 'Red flag', tone: 'danger', Icon: Flag },
  billing: { label: 'Billing', tone: 'warning', Icon: ReceiptText },
  stock: { label: 'Low stock', tone: 'warning', Icon: Package },
  event: { label: 'Calendar', tone: 'info', Icon: CalendarDays },
};

// One alert = severity badge (icon + word) + time tag. The whole row opens the page where it can be handled.
export default function AlertRow({ alert, showDetail = false }: { alert: AlertItem; showDetail?: boolean }) {
  const { label, tone: usual, Icon } = ALERT_KIND[alert.kind];
  const tone = alert.severity === 'high' ? 'danger' : usual;
  return (
    <Link to={alert.to} className={showDetail ? 'alert-row with-detail' : 'alert-row'}>
      <span className={`alert-icon ${tone}`}>
        <Icon size={18} aria-hidden />
      </span>
      <span className="alert-main">
        <strong>{alert.residentName}</strong>
        <span>{alert.title}</span>
      </span>
      {showDetail && <span className="alert-detail">{alert.detail}</span>}
      <span className="alert-meta">
        <Badge tone={tone} icon={Icon}>
          {label}
        </Badge>
        <span className="time-tag">
          {alert.kind !== 'redFlag' && <Clock size={12} aria-hidden />}
          {alert.when}
        </span>
      </span>
      <ChevronRight size={16} className="alert-go" aria-hidden />
    </Link>
  );
}
