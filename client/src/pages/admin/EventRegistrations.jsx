import { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowLeft, Users, Calendar, RefreshCw } from 'lucide-react';
import api, { getApiErrorMessage } from '../../api/axios';
import Layout from '../../components/Layout';
import LoadingSpinner from '../../components/LoadingSpinner';
import EmptyState from '../../components/EmptyState';
import StatusBadge from '../../components/StatusBadge';

const formatDateTime = (iso) =>
  new Date(iso).toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

const EventRegistrations = () => {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchRegistrations = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/events/${id}/registrations`);
      setData(res.data?.data || null);
    } catch (err) {
      const msg = getApiErrorMessage(err, 'Failed to load event registrations.');
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchRegistrations();
  }, [fetchRegistrations]);

  const event = data?.event;
  const registrations = data?.registrations || [];

  return (
    <Layout
      title={event ? `Registrations: ${event.eventName}` : 'Event Registrations'}
      subtitle={event ? `Scheduled for ${formatDateTime(event.eventDate)}` : 'Attendee breakdown'}
      actions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={fetchRegistrations}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
          <Link
            to="/admin"
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Events</span>
          </Link>
        </div>
      }
    >
      {loading ? (
        <LoadingSpinner label="Loading event registrations..." />
      ) : error || !event ? (
        <EmptyState
          icon={Users}
          title="Unable to load registrations"
          description={error || 'Event not found.'}
          action={
            <Link
              to="/admin"
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              Return to Admin Dashboard
            </Link>
          }
        />
      ) : (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Total Capacity
              </p>
              <p className="mt-1 text-2xl font-bold text-slate-900">{event.totalSeats}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Confirmed Registrations
              </p>
              <p className="mt-1 text-2xl font-bold text-indigo-600">{data.confirmedCount}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Remaining Seats
              </p>
              <p className="mt-1 text-2xl font-bold text-emerald-600">{data.remainingSeats}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Cancelled
              </p>
              <p className="mt-1 text-2xl font-bold text-slate-500">{data.cancelledCount}</p>
            </div>
          </div>

          {registrations.length === 0 ? (
            <EmptyState
              icon={Calendar}
              title="No registrations yet"
              description="No users have registered for this event yet."
            />
          ) : (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="px-5 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Attendee Name
                      </th>
                      <th className="px-5 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Email
                      </th>
                      <th className="px-5 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Status
                      </th>
                      <th className="px-5 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Registered At
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {registrations.map((reg) => (
                      <tr key={reg._id} className="hover:bg-slate-50/70">
                        <td className="whitespace-nowrap px-5 py-4 text-sm font-medium text-slate-900">
                          {reg.userId?.name || 'Unknown User'}
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 text-sm text-slate-600">
                          {reg.userId?.email || '—'}
                        </td>
                        <td className="whitespace-nowrap px-5 py-4">
                          <StatusBadge
                            variant={reg.status === 'Confirmed' ? 'success' : 'neutral'}
                          >
                            {reg.status}
                          </StatusBadge>
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 text-sm text-slate-500">
                          {formatDateTime(reg.registeredAt || reg.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </Layout>
  );
};

export default EventRegistrations;
