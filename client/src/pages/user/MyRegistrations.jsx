import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Calendar, Ticket, Clock, XCircle } from 'lucide-react';
import api, { getApiErrorMessage } from '../../api/axios';
import Layout from '../../components/Layout';
import LoadingSpinner from '../../components/LoadingSpinner';
import EmptyState from '../../components/EmptyState';
import StatusBadge from '../../components/StatusBadge';
import ConfirmDialog from '../../components/ConfirmDialog';

const formatDateTime = (iso) =>
  new Date(iso).toLocaleString(undefined, {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

const MyRegistrations = () => {
  const [registrations, setRegistrations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelling, setCancelling] = useState(false);

  const fetchRegistrations = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/registrations/my');
      setRegistrations(res.data?.data?.registrations || []);
    } catch (err) {
      const msg = getApiErrorMessage(err, 'Failed to load your registrations.');
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRegistrations();
  }, [fetchRegistrations]);

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      await api.delete(`/registrations/${cancelTarget._id}`);
      toast.success('Registration cancelled and seat restored.');
      setCancelTarget(null);
      await fetchRegistrations();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Could not cancel registration.'));
    } finally {
      setCancelling(false);
    }
  };

  return (
    <Layout
      title="My Registrations"
      subtitle="View your confirmed bookings, past registrations, and cancel seats"
    >
      {loading ? (
        <LoadingSpinner label="Loading your registrations..." />
      ) : error ? (
        <EmptyState
          icon={Ticket}
          title="Unable to load registrations"
          description={error}
          action={
            <button
              type="button"
              onClick={fetchRegistrations}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              Try Again
            </button>
          }
        />
      ) : registrations.length === 0 ? (
        <EmptyState
          icon={Ticket}
          title="No registrations yet"
          description="You haven't registered for any events yet. Browse upcoming events to book a seat."
          action={
            <Link
              to="/dashboard"
              className="inline-flex items-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              Browse Events
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          {registrations.map((reg) => {
            const event = reg.eventId;
            const isConfirmed = reg.status === 'Confirmed';

            return (
              <div
                key={reg._id}
                className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="text-base font-semibold text-slate-900">
                      {event ? event.eventName : 'Event unavailable'}
                    </h2>
                    <StatusBadge variant={isConfirmed ? 'success' : 'neutral'}>
                      {reg.status}
                    </StatusBadge>
                  </div>

                  {event && (
                    <p className="text-sm text-slate-600 line-clamp-2">{event.description}</p>
                  )}

                  <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-500">
                    {event && (
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-slate-400" />
                        Event: {formatDateTime(event.eventDate)}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 text-slate-400" />
                      Registered: {formatDateTime(reg.registeredAt || reg.createdAt)}
                    </span>
                    {event && (
                      <span>
                        Availability: {event.availableSeats} / {event.totalSeats} seats
                      </span>
                    )}
                  </div>
                </div>

                <div className="shrink-0">
                  {isConfirmed ? (
                    <button
                      type="button"
                      onClick={() => setCancelTarget(reg)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-sm font-medium text-rose-700 transition-colors hover:bg-rose-100"
                    >
                      <XCircle className="h-4 w-4" />
                      <span>Cancel Booking</span>
                    </button>
                  ) : (
                    <span className="text-xs font-medium text-slate-400">
                      Cancelled — rebook from Events
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel Registration?"
        message={`Are you sure you want to cancel your registration for "${
          cancelTarget?.eventId?.eventName || 'this event'
        }"? Your seat will be released immediately.`}
        confirmLabel="Yes, Cancel Booking"
        cancelLabel="Keep Seat"
        loading={cancelling}
        onConfirm={handleConfirmCancel}
        onCancel={() => !cancelling && setCancelTarget(null)}
      />
    </Layout>
  );
};

export default MyRegistrations;
