import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Field, Modal } from '../ui';
import { useAuth } from '../../auth/AuthContext';
import AmountInput from './AmountInput';
import { logActivity } from '../../lib/activity';
import { CATEGORIES, peso, type Preset, type Rates } from '../../lib/billing';
import { saveSetting } from '../../lib/settings';
import type { ChargeCategory } from '../../types';

/** Standard rates. A change applies to new bills only; bills already made keep their amounts. */
export default function RatesModal({ rates, onClose }: { rates: Rates; onClose: () => void }) {
  const { profile } = useAuth();
  const [v, setV] = useState<Rates>(rates);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const setPreset = (id: string, p: Partial<Preset>) => setV({ ...v, presets: v.presets.map((x) => (x.id === id ? { ...x, ...p } : x)) });

  async function save() {
    if (!profile) return;
    if (v.discount > v.treatmentFee) return setError('The discount is bigger than the treatment fee.');
    if (v.presets.some((p) => !p.item.trim())) return setError('Every other charge needs a name.');
    setBusy(true);
    try {
      await saveSetting('billing', { ...v, presets: v.presets.map((p) => ({ ...p, item: p.item.trim() })) });
      await logActivity(profile, 'Changed the billing rates', `Treatment ${peso(v.treatmentFee)} less ${peso(v.discount)}, medical ${peso(v.medicalFee)}`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save.');
      setBusy(false);
    }
  }

  return (
    <Modal title="Billing rates" onClose={onClose}>
      <div className="form-stack">
        <p className="muted small-text">Changes apply to new bills only. Bills already made keep their amounts.</p>
        <div className="form-grid">
          <Field label="Treatment fee per month">
            <AmountInput label="Treatment fee per month" value={v.treatmentFee} onChange={(n) => setV({ ...v, treatmentFee: n })} />
          </Field>
          <Field label="Standard discount">
            <AmountInput label="Standard discount" value={v.discount} onChange={(n) => setV({ ...v, discount: n })} />
          </Field>
          <Field label="Medical fee (first month only)">
            <AmountInput label="Medical fee" value={v.medicalFee} onChange={(n) => setV({ ...v, medicalFee: n })} />
          </Field>
          <div className="info">
            <small>First month / following months</small>
            <strong>
              {peso(v.treatmentFee - v.discount + v.medicalFee)} / {peso(v.treatmentFee - v.discount)}
            </strong>
          </div>
        </div>
        <div>
          <strong>Other charges</strong>
          <p className="muted small-text">Leave the price at 0 when it changes every time.</p>
          <ul className="type-list">
            {v.presets.map((p) => (
              <li key={p.id}>
                <input aria-label="Charge name" value={p.item} onChange={(e) => setPreset(p.id, { item: e.target.value })} />
                <select aria-label={`Group of ${p.item}`} value={p.category} onChange={(e) => setPreset(p.id, { category: e.target.value as ChargeCategory })}>
                  {CATEGORIES.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label}
                    </option>
                  ))}
                </select>
                <AmountInput label={`Price of ${p.item}`} value={p.price} onChange={(n) => setPreset(p.id, { price: n })} />
                <button type="button" className="icon-btn" aria-label={`Remove ${p.item}`} onClick={() => setV({ ...v, presets: v.presets.filter((x) => x.id !== p.id) })}>
                  <Trash2 size={15} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="btn small"
            onClick={() => setV({ ...v, presets: [...v.presets, { id: `p${Date.now()}`, category: 'services', item: '', price: 0 }] })}
          >
            <Plus size={14} aria-hidden /> Add charge
          </button>
        </div>
        {error && <div className="error">{error}</div>}
        <div className="form-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" onClick={() => void save()} disabled={busy}>
            {busy ? 'Saving…' : 'Save rates'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
