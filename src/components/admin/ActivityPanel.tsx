import { useEffect, useState } from 'react';
import { authFetch } from '../../lib/session';

/** One staff change, as the server records it. The values that were submitted are never included. */
interface ActivityEntryDTO {
  id: number;
  actor: string;
  action: string;
  summary: string;
  createdAt: string;
}

function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function ActivityPanel({ onNotify }: { onNotify: (message: string) => void }) {
  const [entries, setEntries] = useState<ActivityEntryDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadActivity = async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/admin/activity');
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Could not load the activity log.');
        return;
      }
      setEntries(Array.isArray(data.activity) ? (data.activity as ActivityEntryDTO[]) : []);
      setError('');
    } catch {
      setError('Could not load the activity log. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadActivity();
  }, []);

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[#141715]">Activity Log</h1>
          <p className="text-xs text-[#141715]/65 mt-1">
            Every change made in the shopkeeper area, newest first: orders, stock, products, coupons, settings and
            requests. Entries say what changed, not the values that were entered. Showing the latest 200.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            void loadActivity();
            onNotify('Activity log refreshed.');
          }}
          className="rounded-lg border border-[#141715]/20 px-3 py-1.5 text-xs font-semibold hover:bg-[#141715]/5"
        >
          Refresh
        </button>
      </div>

      {error && <p className="text-xs text-[#991B1B]">{error}</p>}

      {loading && entries.length === 0 ? (
        <p className="text-xs text-[#141715]/60">Loading the activity log…</p>
      ) : entries.length === 0 ? (
        <p className="text-xs text-[#141715]/60">No changes recorded yet.</p>
      ) : (
        <div className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-[#F9F6F0] text-left text-xs text-[#141715]/60">
              <tr>
                <th className="px-4 py-2 font-semibold">When</th>
                <th className="px-4 py-2 font-semibold">Who</th>
                <th className="px-4 py-2 font-semibold">What changed</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => (
                <tr key={entry.id} className="border-t border-[#141715]/10 align-top">
                  <td className="px-4 py-2 whitespace-nowrap text-xs text-[#141715]/70 tabular-nums">
                    {formatWhen(entry.createdAt)}
                  </td>
                  <td className="px-4 py-2 text-xs text-[#141715]/80">{entry.actor || 'Unknown'}</td>
                  <td className="px-4 py-2 text-[#141715]">{entry.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
