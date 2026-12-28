import { useCollection } from '../lib/useCollection';
import { formatDate, formatTime } from '../lib/dates';
import { Empty, PageHeader, Spinner } from '../components/ui';
import { ROLE_LABELS, type ActivityEntry } from '../types';

export default function ActivityLog() {
  const { data, loading, error } = useCollection<ActivityEntry>('activity', 'at', 'desc', 200);

  return (
    <>
      <PageHeader title="Activity log" subtitle="Who did what. Entries cannot be edited or deleted. Showing the latest 200." />
      {error && <div className="error">{error}</div>}
      {loading ? (
        <Spinner />
      ) : data.length === 0 ? (
        <Empty text="No activity recorded yet." />
      ) : (
        <div className="card table-wrap">
          <table>
            <thead>
              <tr>
                <th>When</th>
                <th>Staff</th>
                <th>Role</th>
                <th>Action</th>
                <th>Record</th>
              </tr>
            </thead>
            <tbody>
              {data.map((a) => (
                <tr key={a.id}>
                  <td>
                    {formatDate(a.at)} {formatTime(a.at)}
                  </td>
                  <td className="strong">{a.name}</td>
                  <td>{ROLE_LABELS[a.role] ?? a.role}</td>
                  <td>{a.action}</td>
                  <td>{a.target}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
