import { Minus, Pencil, Plus, ScrollText } from 'lucide-react';
import { formatDate } from '../../lib/dates';
import { isLow } from '../../lib/stock';
import { Badge } from '../ui';
import type { StockItem, StockMove } from '../../types';

const short = (m?: { qty: number; date: string } | null) =>
  m ? (
    <span className="last-move">
      {m.qty}
      <small>{formatDate(m.date)}</small>
    </span>
  ) : (
    '-'
  );

/** Stock now, last in and last out, the way the facility reads its stock card. */
export default function StockTable({
  items,
  canEdit,
  facility,
  onMove,
  onCard,
  onEdit,
}: {
  items: StockItem[];
  canEdit: boolean;
  facility: boolean;
  onMove: (i: StockItem, t: StockMove['type']) => void;
  onCard: (i: StockItem) => void;
  onEdit: (i: StockItem) => void;
}) {
  return (
    <div className="table-wrap">
      <table className="stock-table stack-table">
        <thead>
          <tr>
            <th>Item</th>
            <th className="num">In stock</th>
            {!facility && <th className="num">To bring</th>}
            <th>Last in</th>
            <th>Last out</th>
            <th>
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((i) => (
            <tr key={i.id} className={i.hidden ? 'voided' : undefined}>
              <td>
                <strong>{i.name}</strong>
                {i.note && <span className="muted small-text block">{i.note}</span>}
              </td>
              <td className="num">
                <strong className="qty">{i.qty}</strong> <span className="muted small-text">{i.unit}</span>
                {facility && isLow(i) && (
                  <span className="block">
                    <Badge tone={i.qty === 0 ? 'danger' : 'warning'}>{i.qty === 0 ? 'Out of stock' : 'Low stock'}</Badge>
                  </span>
                )}
              </td>
              {!facility && <td className="num muted">{i.min || '-'}</td>}
              <td>{short(i.lastIn)}</td>
              <td>{short(i.lastOut)}</td>
              <td>
                <span className="row-actions">
                  {canEdit && (
                    <>
                      <button className="btn small" onClick={() => onMove(i, 'in')} aria-label={`Stock in: ${i.name}`}>
                        <Plus size={14} aria-hidden /> In
                      </button>
                      <button className="btn small" onClick={() => onMove(i, 'out')} disabled={i.qty <= 0} aria-label={`Stock out: ${i.name}`}>
                        <Minus size={14} aria-hidden /> Out
                      </button>
                    </>
                  )}
                  <button className="icon-btn" onClick={() => onCard(i)} aria-label={`Stock card of ${i.name}`} title="Stock card">
                    <ScrollText size={15} aria-hidden />
                  </button>
                  {canEdit && (
                    <button className="icon-btn" onClick={() => onEdit(i)} aria-label={`Edit ${i.name}`}>
                      <Pencil size={15} aria-hidden />
                    </button>
                  )}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
