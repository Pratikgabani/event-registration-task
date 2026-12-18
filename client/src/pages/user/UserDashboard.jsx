import { useState, useEffect, useCallback } from 'react';
import toast from 'react-hot-toast';
import { Search, Calendar, Users, CheckCircle2, RefreshCw } from 'lucide-react';
import api, { getApiErrorMessage } from '../../api/axios';
import Layout from '../../components/Layout';
import LoadingSpinner from '../../components/LoadingSpinner';
import EmptyState from '../../components/EmptyState';
import StatusBadge from '../../components/StatusBadge';

const formatEventDate = (isoString) => {
  const date = new Date(isoString);
  return date.toLocaleString(undefined, {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const UserDashboard = () => {
  const [events, setEvents] = useState([]);
  const [confirmedEventIds, setConfirmedEventIds] = useState(new Set());
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [bookingId, setBookingId] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [eventsRes, myRegsRes] = await Promise.all([
        api.get('/events', {
          params: debouncedSearch ? { search: debouncedSearch } : {},
        }),
        api.get('/registrations/my'),
      ]);

      setEvents(eventsRes.data?.data?.events || []);
      const regs = myRegsRes.data?.data?.registrations || [];
      const activeIds = new Set(
        regs
          .filter((r) => r.status === 'Confirmed' && r.eventId)
          .map((r) => (typeof r.eventId === 'object' ? r.eventId._id : r.eventId))
      );
      setConfirmedEventIds(activeIds);
    } catch (err) {
      const msg = getApiErrorMessage(err, 'Failed to load events.');
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleBookSeat = async (eventId, eventName) => {
    setBookingId(eventId);
    try {
      await api.post(`/events/${eventId}/register`);
      toast.success(`Seat confirmed for "${eventName}"!`);
      await fetchData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Could not complete registration.'));
      await fetchData();
    } finally {
      setBookingId(null);
    }
  };

  const totalOpenSeats = events.reduce((acc, ev) => acc + (ev.availableSeats || 0), 0);

  return (
    <Layout
      title="Browse Events"
      subtitle="Explore upcoming events and reserve your seat in real time"
      actions={
        <button
          type="button"
          onClick={fetchData}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          <span className="hidden sm:inline">Refresh</span>
        </button>
      }
    >
      {/* Summary & Search Bar */}
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Events Listed
          </p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{events.length}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Your Active Bookings
          </p>
          <p className="mt-1 text-2xl font-bold text-indigo-600">{confirmedEventIds.size}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Total Seats Open
          </p>
          <p className="mt-1 text-2xl font-bold text-emerald-600">{totalOpenSeats}</p>
        </div>
      </div>

      <div className="mb-6">
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search events by name..."
            aria-label="Search events by name"
            className="block w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>
      </div>

      {/* Content Area */}
      {loading ? (
        <LoadingSpinner label="Loading available events..." />
      ) : error ? (
        <EmptyState
          icon={Calendar}
          title="Unable to load events"
          description={error}
          action={
            <button
              type="button"
              onClick={fetchData}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              Try Again
            </button>
          }
        />
      ) : events.length === 0 ? (
        <EmptyState
          icon={Calendar}
          title={debouncedSearch ? 'No matching events found' : 'No events available yet'}
          description={
            debouncedSearch
              ? `No events matched "${debouncedSearch}". Try a different keyword.`
              : 'Check back soon—admins have not published any events yet.'
          }
          action={
            debouncedSearch ? (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Clear Search
              </button>
            ) : null
          }
        />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {events.map((event) => {
            const isConfirmed = confirmedEventIds.has(event._id);
            const isPast = new Date(event.eventDate) <= new Date();
            const isSoldOut = event.availableSeats <= 0;
            const seatRatio =
              event.totalSeats > 0 ? Math.round((event.availableSeats / event.totalSeats) * 100) : 0;

            let badge = <StatusBadge variant="success">{event.availableSeats} seats left</StatusBadge>;
            if (isPast) {
              badge = <StatusBadge variant="neutral">Past Event</StatusBadge>;
            } else if (isSoldOut) {
              badge = <StatusBadge variant="danger">Sold Out</StatusBadge>;
            } else if (event.availableSeats <= Math.max(2, Math.ceil(event.totalSeats * 0.2))) {
              badge = <StatusBadge variant="warning">Only {event.availableSeats} left</StatusBadge>;
            }

            const isDisabled = isConfirmed || isSoldOut || isPast || bookingId === event._id;

            return (
              <article
                key={event._id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition-shadow hover:shadow-md"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="text-base font-semibold text-slate-900 line-clamp-2">
                      {event.eventName}
                    </h2>
                    {badge}
                  </div>

                  <p className="mt-2.5 text-sm text-slate-600 line-clamp-3">{event.description}</p>

                  <div className="mt-4 space-y-2 border-t border-slate-100 pt-4 text-xs text-slate-500">
                    <div className="flex items-center gap-2">
                      <Calendar className="h-4 w-4 shrink-0 text-slate-400" />
                      <span>{formatEventDate(event.eventDate)}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Users className="h-4 w-4 shrink-0 text-slate-400" />
                        <span>
                          <strong className="font-semibold text-slate-700">
                            {event.availableSeats}
                          </strong>{' '}
                          of {event.totalSeats} seats available
                        </span>
                      </div>
                      <span className="font-medium text-slate-500">{seatRatio}%</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full transition-all ${
                          isSoldOut
                            ? 'bg-rose-500'
                            : seatRatio <= 25
                            ? 'bg-amber-500'
                            : 'bg-emerald-500'
                        }`}
                        style={{ width: `${seatRatio}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="mt-5">
                  {isConfirmed ? (
                    <div className="flex w-full items-center justify-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-700">
                      <CheckCircle2 className="h-4 w-4" />
                      <span>Registered</span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={isDisabled}
                      onClick={() => handleBookSeat(event._id, event.eventName)}
                      className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
                    >
                      {bookingId === event._id
                        ? 'Reserving Seat...'
                        : isPast
                        ? 'Event Ended'
                        : isSoldOut
                        ? 'No Seats Available'
                        : 'Register Seat'}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </Layout>
  );
};

export default UserDashboard;
