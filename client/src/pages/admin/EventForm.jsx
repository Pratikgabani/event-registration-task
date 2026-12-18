import { useState, useEffect } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowLeft, Save } from 'lucide-react';
import api, { getApiErrorMessage } from '../../api/axios';
import Layout from '../../components/Layout';
import LoadingSpinner from '../../components/LoadingSpinner';

const toLocalInputValue = (isoString) => {
  const d = new Date(isoString);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
};

const EventForm = () => {
  const { id } = useParams();
  const isEditMode = Boolean(id);
  const navigate = useNavigate();

  const [eventName, setEventName] = useState('');
  const [description, setDescription] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [totalSeats, setTotalSeats] = useState('50');
  const [loading, setLoading] = useState(isEditMode);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isEditMode) return;

    let isMounted = true;
    const loadEvent = async () => {
      try {
        const res = await api.get(`/events/${id}`);
        const ev = res.data?.data?.event;
        if (isMounted && ev) {
          setEventName(ev.eventName);
          setDescription(ev.description);
          setEventDate(toLocalInputValue(ev.eventDate));
          setTotalSeats(String(ev.totalSeats));
        }
      } catch (err) {
        toast.error(getApiErrorMessage(err, 'Failed to load event details.'));
        navigate('/admin', { replace: true });
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    loadEvent();
    return () => {
      isMounted = false;
    };
  }, [id, isEditMode, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!eventName.trim()) {
      toast.error('Event name is required.');
      return;
    }
    if (!description.trim()) {
      toast.error('Description is required.');
      return;
    }
    if (!eventDate) {
      toast.error('Event date and time are required.');
      return;
    }

    const parsedDate = new Date(eventDate);
    if (Number.isNaN(parsedDate.getTime())) {
      toast.error('Please enter a valid date.');
      return;
    }
    if (!isEditMode && parsedDate.getTime() <= Date.now()) {
      toast.error('Event date must be in the future.');
      return;
    }

    const seatsNum = Number(totalSeats);
    if (!Number.isInteger(seatsNum) || seatsNum < 1) {
      toast.error('Total seats must be a positive integer.');
      return;
    }

    const payload = {
      eventName: eventName.trim(),
      description: description.trim(),
      eventDate: parsedDate.toISOString(),
      totalSeats: seatsNum,
    };

    setSubmitting(true);
    try {
      if (isEditMode) {
        await api.put(`/events/${id}`, payload);
        toast.success('Event updated successfully.');
      } else {
        await api.post('/events', payload);
        toast.success('Event created successfully.');
      }
      navigate('/admin');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to save event.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Layout
      title={isEditMode ? 'Edit Event' : 'Create New Event'}
      subtitle={
        isEditMode
          ? 'Update event details or adjust seating capacity'
          : 'Publish a new event with limited seating capacity'
      }
      actions={
        <Link
          to="/admin"
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Events</span>
        </Link>
      }
    >
      {loading ? (
        <LoadingSpinner label="Loading event details..." />
      ) : (
        <div className="mx-auto max-w-2xl rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <form onSubmit={handleSubmit} className="space-y-5" noValidate>
            <div>
              <label htmlFor="eventName" className="block text-sm font-medium text-slate-700">
                Event Name
              </label>
              <input
                id="eventName"
                type="text"
                required
                maxLength={150}
                value={eventName}
                onChange={(e) => setEventName(e.target.value)}
                placeholder="e.g., Full-Stack Engineering Summit 2026"
                className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label htmlFor="description" className="block text-sm font-medium text-slate-700">
                Description
              </label>
              <textarea
                id="description"
                rows={4}
                required
                maxLength={2000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the agenda, speakers, venue, and what attendees will learn..."
                className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label htmlFor="eventDate" className="block text-sm font-medium text-slate-700">
                  Date &amp; Time
                </label>
                <input
                  id="eventDate"
                  type="datetime-local"
                  required
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div>
                <label htmlFor="totalSeats" className="block text-sm font-medium text-slate-700">
                  Total Seats
                </label>
                <input
                  id="totalSeats"
                  type="number"
                  min={1}
                  step={1}
                  required
                  value={totalSeats}
                  onChange={(e) => setTotalSeats(e.target.value)}
                  className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
                {isEditMode && (
                  <p className="mt-1 text-xs text-slate-500">
                    Cannot be reduced below the number of confirmed registrations.
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-5">
              <Link
                to="/admin"
                className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </Link>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 disabled:opacity-60"
              >
                <Save className="h-4 w-4" />
                <span>
                  {submitting
                    ? 'Saving...'
                    : isEditMode
                    ? 'Update Event'
                    : 'Create Event'}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}
    </Layout>
  );
};

export default EventForm;
