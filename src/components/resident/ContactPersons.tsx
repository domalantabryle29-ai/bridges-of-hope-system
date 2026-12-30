import { useState, type FormEvent } from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import { Pencil, Phone, Plus, Trash2, UserRound } from 'lucide-react';
import { db } from '../../firebase';
import { useAuth } from '../../auth/AuthContext';
import { logActivity } from '../../lib/activity';
import { Badge, Field } from '../ui';
import type { ContactPerson, Resident } from '../../types';

const RELATIONSHIPS = ['Mother', 'Father', 'Wife', 'Husband', 'Sibling', 'Son', 'Daughter', 'Guardian', 'Other relative'];
const blank = (): ContactPerson => ({ id: '', name: '', relationship: '', phone: '', address: '', primary: false });

/** Family members to call (the facility's "contact person"). The first one added is the main contact. */
export default function ContactPersons({ resident, canEdit }: { resident: Resident; canEdit: boolean }) {
  const { profile } = useAuth();
  const people = resident.contactPersons ?? [];
  const [editing, setEditing] = useState<ContactPerson | null>(null);
  const [error, setError] = useState('');

  // Older records kept one guardian and one number in the Admin tab; still show them.
  const legacy =
    !people.length && (resident.admin?.guardian || resident.admin?.contact)
      ? { name: resident.admin.guardian ?? '', phone: resident.admin.contact ?? '' }
      : null;

  const sorted = [...people].sort((a, b) => Number(b.primary) - Number(a.primary));

  async function write(next: ContactPerson[], action: string, target: string) {
    if (!profile) return;
    setError('');
    try {
      await updateDoc(doc(db, 'residents', resident.id), { contactPersons: next });
      await logActivity(profile, action, `${resident.fullName}: ${target}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save.');
    }
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!editing) return;
    const person: ContactPerson = {
      ...editing,
      id: editing.id || `c${Date.now()}`,
      name: editing.name.trim(),
      relationship: editing.relationship.trim(),
      phone: editing.phone.trim(),
      address: editing.address.trim(),
    };
    const exists = people.some((p) => p.id === person.id);
    let next = exists ? people.map((p) => (p.id === person.id ? person : p)) : [...people, person];
    if (!next.some((p) => p.primary)) next = next.map((p, i) => ({ ...p, primary: i === 0 }));
    if (person.primary) next = next.map((p) => ({ ...p, primary: p.id === person.id }));
    await write(next, exists ? 'Edited contact person' : 'Added contact person', person.name);
    setEditing(null);
  }

  async function remove(p: ContactPerson) {
    if (!window.confirm(`Remove ${p.name} from the contact persons?`)) return;
    let next = people.filter((x) => x.id !== p.id);
    if (next.length && !next.some((x) => x.primary)) next = next.map((x, i) => ({ ...x, primary: i === 0 }));
    await write(next, 'Removed contact person', p.name);
  }

  return (
    <div className="card">
      <div className="card-head">
        <h2 className="card-title">Contact person</h2>
        {canEdit && !editing && (
          <button className="btn small" onClick={() => setEditing({ ...blank(), primary: people.length === 0 })}>
            <Plus size={14} aria-hidden /> Add contact person
          </button>
        )}
      </div>
      <p className="muted small-text">Family members the center calls, not the resident's own number.</p>

      {error && <div className="error">{error}</div>}

      {sorted.length === 0 && !legacy && !editing && (
        <p className="muted">No contact person yet.{canEdit ? ' Add at least one family member.' : ''}</p>
      )}

      <ul className="contact-list">
        {legacy && (
          <li className="contact">
            <span className="contact-icon" aria-hidden>
              <UserRound size={18} />
            </span>
            <div className="contact-main">
              <strong>{legacy.name || 'Guardian'}</strong>
              <span className="muted">From the older Admin record</span>
              {legacy.phone && (
                <a href={`tel:${legacy.phone.replace(/\s+/g, '')}`} className="contact-phone">
                  <Phone size={13} aria-hidden /> {legacy.phone}
                </a>
              )}
            </div>
          </li>
        )}
        {sorted.map((p) => (
          <li key={p.id} className="contact">
            <span className="contact-icon" aria-hidden>
              <UserRound size={18} />
            </span>
            <div className="contact-main">
              <strong>
                {p.name} {p.primary && <Badge tone="brand">Main contact</Badge>}
              </strong>
              <span className="muted">{[p.relationship, p.address].filter(Boolean).join(' · ') || 'No details yet'}</span>
              {p.phone && (
                <a href={`tel:${p.phone.replace(/\s+/g, '')}`} className="contact-phone">
                  <Phone size={13} aria-hidden /> {p.phone}
                </a>
              )}
            </div>
            {canEdit && (
              <div className="contact-actions">
                <button className="icon-btn" onClick={() => setEditing(p)} aria-label={`Edit ${p.name}`}>
                  <Pencil size={16} aria-hidden />
                </button>
                <button className="icon-btn" onClick={() => remove(p)} aria-label={`Remove ${p.name}`}>
                  <Trash2 size={16} aria-hidden />
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>

      {editing && (
        <form onSubmit={save} className="form-grid contact-form">
          <Field label="Name *">
            <input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} required autoFocus />
          </Field>
          <Field label="Relationship">
            <input
              value={editing.relationship}
              list="relationship-list"
              onChange={(e) => setEditing({ ...editing, relationship: e.target.value })}
              placeholder="e.g. Mother"
            />
            <datalist id="relationship-list">
              {RELATIONSHIPS.map((r) => (
                <option key={r} value={r} />
              ))}
            </datalist>
          </Field>
          <Field label="Mobile number *">
            <input
              type="tel"
              inputMode="tel"
              value={editing.phone}
              onChange={(e) => setEditing({ ...editing, phone: e.target.value })}
              required
            />
          </Field>
          <Field label="Address">
            <input value={editing.address} onChange={(e) => setEditing({ ...editing, address: e.target.value })} />
          </Field>
          <label className="check-row full">
            <input
              type="checkbox"
              checked={editing.primary}
              onChange={(e) => setEditing({ ...editing, primary: e.target.checked })}
            />
            Main contact (shown first)
          </label>
          <div className="form-actions full">
            <button type="button" className="btn" onClick={() => setEditing(null)}>
              Cancel
            </button>
            <button className="btn primary">Save contact person</button>
          </div>
        </form>
      )}
    </div>
  );
}
