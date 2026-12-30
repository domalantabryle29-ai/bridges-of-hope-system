import { doc, updateDoc } from 'firebase/firestore';
import { Eye, Info, Minus, Pencil } from 'lucide-react';
import { db } from '../firebase';
import { useAuth } from '../auth/AuthContext';
import { useCollection } from '../lib/useCollection';
import { logActivity } from '../lib/activity';
import { ACCESS_TABLE } from '../lib/permissions';
import { Empty, PageHeader, Spinner } from '../components/ui';
import { ROLE_LABELS, type Role, type StaffUser } from '../types';

const ROLES = Object.keys(ROLE_LABELS) as Role[];

export default function Staff() {
  const { profile } = useAuth();
  const { data: staff, loading, error } = useCollection<StaffUser>('users', 'name');
  if (!profile) return null;

  async function changeRole(s: StaffUser, role: Role) {
    if (!profile) return;
    await updateDoc(doc(db, 'users', s.uid), { role });
    await logActivity(profile, 'Changed staff role', `${s.name}: ${ROLE_LABELS[s.role]} → ${ROLE_LABELS[role]}`);
  }

  async function toggleActive(s: StaffUser) {
    if (!profile) return;
    await updateDoc(doc(db, 'users', s.uid), { active: !s.active, pending: false });
    await logActivity(profile, s.active ? 'Deactivated staff account' : 'Activated staff account', s.name);
  }

  async function approve(s: StaffUser) {
    if (!profile) return;
    await updateDoc(doc(db, 'users', s.uid), { active: true, pending: false });
    await logActivity(profile, 'Approved new staff account', `${s.name} (${s.email})`);
  }

  const waiting = staff.filter((s) => s.pending && !s.active);

  return (
    <>
      <PageHeader
        title="Staff & access"
        subtitle="New accounts wait here until you approve them, then start as House Staff. You cannot change your own role."
      />

      {waiting.length > 0 && (
        <div className="notice warn" role="status">
          <Info size={16} aria-hidden />
          <span>
            <strong>
              {waiting.length} {waiting.length === 1 ? 'account is' : 'accounts are'} waiting for approval.
            </strong>{' '}
            Approve only people you know. Until then they cannot see any resident information.
          </span>
        </div>
      )}

      <div className="notice info">
        <Info size={16} aria-hidden />
        <span>
        Use accounts only for work and never share passwords. Resident information is protected by the Data Privacy Act of 2012 (RA 10173).
        </span>
      </div>

      {error && <div className="error">{error}</div>}
      {loading ? (
        <Spinner />
      ) : staff.length === 0 ? (
        <Empty text="No staff yet." />
      ) : (
        <div className="card table-wrap">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Account</th>
              </tr>
            </thead>
            <tbody>
              {staff.map((s) => {
                const me = s.uid === profile.uid;
                return (
                  <tr key={s.uid}>
                    <td className="strong">
                      {s.name} {me && <span className="pill grey">you</span>}
                    </td>
                    <td>{s.email}</td>
                    <td>
                      <select value={s.role} disabled={me} onChange={(e) => changeRole(s, e.target.value as Role)}>
                        {(Object.keys(ROLE_LABELS) as Role[]).map((r) => (
                          <option key={r} value={r}>
                            {ROLE_LABELS[r]}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      {s.pending && !s.active ? (
                        <button className="btn small primary" onClick={() => approve(s)}>
                          Approve
                        </button>
                      ) : (
                        <button className="btn small" disabled={me} onClick={() => toggleActive(s)}>
                          {s.active ? 'Active · turn off' : 'Off · turn on'}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <section className="card">
        <h2 className="card-title">Who can open what</h2>
        <p className="muted small-text">The facility still needs to confirm this list. The same limits are enforced by the database, not only by hiding buttons.</p>
        <div className="table-wrap">
          <table className="access">
            <thead>
              <tr>
                <th>Part of the system</th>
                {ROLES.map((r) => (
                  <th key={r}>{ROLE_LABELS[r].split(' /')[0]}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ACCESS_TABLE.map((row) => (
                <tr key={row.area}>
                  <td>
                    {row.area}
                    {row.note && <span className="muted small-text block">{row.note}</span>}
                  </td>
                  {ROLES.map((r) => {
                    const l = row.levels[r];
                    const Icon = l === 'edit' ? Pencil : l === 'view' ? Eye : Minus;
                    return (
                      <td key={r}>
                        <span className={`level ${l}`}>
                          <Icon size={13} aria-hidden /> {l === 'edit' ? 'Can edit' : l === 'view' ? 'View only' : 'No access'}
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
