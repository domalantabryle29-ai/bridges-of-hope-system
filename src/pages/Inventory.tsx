import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Package, Plus, Printer, Search } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import StockTable from '../components/stock/StockTable';
import { StockCardModal, StockItemModal, StockMoveModal, type Owner } from '../components/stock/StockModals';
import { EmptyState, PageHeader, Spinner } from '../components/ui';
import { canEditStock } from '../lib/permissions';
import { FACILITY, STOCK_CATEGORIES, isLow } from '../lib/stock';
import { useCollection } from '../lib/useCollection';
import type { StockCategory, StockItem, StockMove } from '../types';

const OWNER: Owner = { place: FACILITY, who: 'Facility stock', facility: true };

/** The facility's own stock. Residents' belongings are on each resident's profile. */
export default function Inventory() {
  const { profile } = useAuth();
  const { data, loading, error } = useCollection<StockItem>('stockItems', 'name');
  const [tab, setTab] = useState<'all' | 'low' | StockCategory>('all');
  const [q, setQ] = useState('');
  const [showHidden, setShowHidden] = useState(false);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<StockItem | null>(null);
  const [card, setCard] = useState<StockItem | null>(null);
  const [move, setMove] = useState<{ item: StockItem; type: StockMove['type'] } | null>(null);

  const visible = useMemo(() => data.filter((i) => showHidden || !i.hidden), [data, showHidden]);
  if (!profile) return null;
  if (loading) return <Spinner />;
  const canEdit = canEditStock(profile.role);
  const low = visible.filter(isLow);
  const inTab = (key: string) => (key === 'all' ? visible : key === 'low' ? low : visible.filter((i) => i.category === key));
  const shown = inTab(tab).filter((i) => i.name.toLowerCase().includes(q.trim().toLowerCase()));
  const tabs = [{ key: 'all', label: 'All' }, ...STOCK_CATEGORIES, { key: 'low', label: 'Low stock' }] as { key: typeof tab; label: string }[];

  return (
    <>
      <PageHeader
        title="Facility stock"
        subtitle="Medical, supplies, food and equipment of the center. A resident's own things are on their profile, under Belongings."
        actions={
          <>
            <Link className="btn" to="/print/stock" target="_blank" rel="noopener">
              <Printer size={16} aria-hidden /> Print
            </Link>
            {canEdit && (
              <button className="btn primary" onClick={() => setAdding(true)}>
                <Plus size={16} aria-hidden /> Add item
              </button>
            )}
          </>
        }
      />
      <div className="chips" role="group" aria-label="Filter by group">
        {tabs.map((t) => (
          <button key={t.key} className={tab === t.key ? 'chip active' : 'chip'} aria-pressed={tab === t.key} onClick={() => setTab(t.key)}>
            {t.label} <span className="chip-count">{inTab(t.key).length}</span>
          </button>
        ))}
      </div>
      <div className="toolbar">
        <div className="search-wrap">
          <Search size={16} aria-hidden />
          <input className="search" placeholder="Search an item…" aria-label="Search an item" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {data.some((i) => i.hidden) && (
          <label className="check">
            <input type="checkbox" checked={showHidden} onChange={(e) => setShowHidden(e.target.checked)} /> Show items no longer used
          </label>
        )}
      </div>
      {error && <div className="error">{error}</div>}
      <section className="card">
        {shown.length === 0 ? (
          <EmptyState
            icon={Package}
            title={data.length === 0 ? 'No stock items yet' : 'No items to show'}
            text={data.length === 0 ? 'Add each item once, then record stock in and stock out.' : 'Try another group or search.'}
          />
        ) : (
          <StockTable items={shown} canEdit={canEdit} facility onMove={(item, type) => setMove({ item, type })} onCard={setCard} onEdit={setEditing} />
        )}
      </section>
      {move && <StockMoveModal owner={OWNER} {...move} onClose={() => setMove(null)} />}
      {card && <StockCardModal owner={OWNER} item={card} onClose={() => setCard(null)} />}
      {(adding || editing) && (
        <StockItemModal
          owner={OWNER}
          item={editing ?? undefined}
          groups={STOCK_CATEGORIES}
          preset={STOCK_CATEGORIES.some((c) => c.key === tab) ? tab : undefined}
          existing={data}
          onClose={() => {
            setAdding(false);
            setEditing(null);
          }}
        />
      )}
    </>
  );
}
