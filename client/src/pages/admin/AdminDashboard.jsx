import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  Users,
  Calendar,
  RefreshCw,
} from 'lucide-react';
import api, { getApiErrorMessage } from '../../api/axios';
import Layout from '../../components/Layout';
import LoadingSpinner from '../../components/LoadingSpinner';
import EmptyState from '../../components/EmptyState';
import StatusBadge from '../../components/StatusBadge';
import ConfirmDialog from '../../components/ConfirmDialog';

const formatDateTime = (iso) =>
  new Date(iso).toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

const AdminDashboard = () => {
  const [events, setEvents] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const fetchEvents = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/events', {
        params: debouncedSearch ? { search: debouncedSearch } : {},
      });
      setEvents(res.data?.data?.events || []);
    } catch (err) {
      const msg = getApiErrorMessage(err, 'Failed to fetch events.');
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch]);

  useEffect(() => {
    fetchEvents();
  }, [fetchEvents]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/events/${deleteTarget._id}`);
      toast.success(`Event "${deleteTarget.eventName}" deleted.`);
      setDeleteTarget(null);
      await fetchEvents();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Could not delete event.'));
    } finally {
      setDeleting(false);
    }
  };

  const totalCapacity = events.reduce((acc, e) => acc + (e.totalSeats || 0), 0);
  const totalRemaining = events.reduce((acc, e) => acc + (e.availableSeats || 0), 0);
  const totalConfirmed = totalCapacity - totalRemaining;

  return (
    <Layout
      title="Admin Event Management"
      subtitle="Create, edit, monitor seat capacity, and inspect attendee registrations"
      actions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={fetchEvents}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
          <Link
            to="/admin/events/new"
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            <span>Create Event</span>
          </Link>
        </div>
      }
    >
      {/* Metrics */}
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">Total Events</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{events.length}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Total Capacity
          </p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{totalCapacity}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Confirmed Bookings
          </p>
          <p className="mt-1 text-2xl font-bold text-indigo-600">{totalConfirmed}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Remaining Seats
          </p>
          <p className="mt-1 text-2xl font-bold text-emerald-600">{totalRemaining}</p>
        </div>
      </div>

      {/* Search */}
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

      {/* Events List */}
      {loading ? (
        <LoadingSpinner label="Loading events..." />
      ) : error ? (
        <EmptyState
          icon={Calendar}
          title="Unable to load events"
          description={error}
          action={
            <button
              type="button"
              onClick={fetchEvents}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              Try Again
            </button>
          }
        />
      ) : events.length === 0 ? (
        <EmptyState
          icon={Calendar}
          title={debouncedSearch ? 'No matching events found' : 'No events created yet'}
          description={
            debouncedSearch
              ? `No events matched "${debouncedSearch}".`
              : 'Get started by creating your first event with seating capacity.'
          }
          action={
            <Link
              to="/admin/events/new"
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" />
              Create Event
            </Link>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-5 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Event
                  </th>
                  <th className="px-5 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Date
                  </th>
                  <th className="px-5 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Capacity
                  </th>
                  <th className="px-5 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Status
                  </th>
                  <th className="px-5 py-3.5 text-right text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {events.map((event) => {
                  const confirmed = event.totalSeats - event.availableSeats;
                  const isSoldOut = event.availableSeats === 0;
                  const isPast = new Date(event.eventDate) <= new Date();

                  return (
                    <tr key={event._id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-4">
                        <p className="font-semibold text-slate-900">{event.eventName}</p>
                        <p className="mt-0.5 max-w-md truncate text-xs text-slate-500">
                          {event.description}
                        </p>
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-sm text-slate-600">
                        {formatDateTime(event.eventDate)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-sm text-slate-700">
                        <span className="font-semibold text-slate-900">{confirmed}</span> booked
                        <span className="text-slate-400"> / </span>
                        {event.totalSeats} total
                        <span className="block text-xs text-slate-500">
                          {event.availableSeats} remaining
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-5 py-4">
                        {isPast ? (
                          <StatusBadge variant="neutral">Past</StatusBadge>
                        ) : isSoldOut ? (
                          <StatusBadge variant="danger">Sold Out</StatusBadge>
                        ) : (
                          <StatusBadge variant="success">Open</StatusBadge>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          <Link
                            to={`/admin/events/${event._id}/registrations`}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            title="View Registrations"
                          >
                            <Users className="h-3.5 w-3.5" />
                            <span>Registrations</span>
                          </Link>
                          <Link
                            to={`/admin/events/${event._id}/edit`}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            title="Edit Event"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            <span>Edit</span>
                          </Link>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(event)}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100"
                            title="Delete Event"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Delete</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Event?"
        message={`Are you sure you want to delete "${deleteTarget?.eventName}"? Events with active confirmed registrations cannot be deleted.`}
        confirmLabel="Delete Event"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => !deleting && setDeleteTarget(null)}
      />
    </Layout>
  );
};

export default AdminDashboard;
