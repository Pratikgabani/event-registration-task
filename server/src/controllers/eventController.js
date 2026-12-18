const Event = require('../models/Event');
const Registration = require('../models/Registration');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { runWithTransactionOrFallback } = require('../utils/transactionHelper');

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const getEvents = asyncHandler(async (req, res) => {
  const { search, upcoming } = req.query;
  const filter = {};

  if (typeof search === 'string' && search.trim().length > 0) {
    filter.eventName = { $regex: escapeRegex(search.trim()), $options: 'i' };
  }

  if (upcoming === 'true') {
    filter.eventDate = { $gte: new Date() };
  }

  const events = await Event.find(filter).sort({ eventDate: 1, createdAt: -1 }).lean();

  res.status(200).json({
    success: true,
    data: {
      events,
    },
  });
});

const getEventById = asyncHandler(async (req, res) => {
  const event = await Event.findById(req.params.id).lean();
  if (!event) {
    throw new AppError('Event not found.', 404);
  }

  res.status(200).json({
    success: true,
    data: {
      event,
    },
  });
});

const createEvent = asyncHandler(async (req, res) => {
  const { eventName, description, eventDate, totalSeats } = req.body;
  const parsedSeats = Number(totalSeats);

  const event = await Event.create({
    eventName: eventName.trim(),
    description: description.trim(),
    eventDate: new Date(eventDate),
    totalSeats: parsedSeats,
    availableSeats: parsedSeats,
  });

  res.status(201).json({
    success: true,
    message: 'Event created successfully.',
    data: {
      event,
    },
  });
});

const updateEvent = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { eventName, description, eventDate, totalSeats } = req.body;
  const newTotalSeats = Number(totalSeats);

  const updatedEvent = await runWithTransactionOrFallback(
    async (session) => {
      const existing = await Event.findById(id).session(session);
      if (!existing) {
        throw new AppError('Event not found.', 404);
      }

      const confirmedCount = await Registration.countDocuments({
        eventId: id,
        status: 'Confirmed',
      }).session(session);

      if (newTotalSeats < confirmedCount) {
        throw new AppError(
          `Total seats cannot be reduced below confirmed registrations (${confirmedCount}).`,
          400
        );
      }

      existing.eventName = eventName.trim();
      existing.description = description.trim();
      existing.eventDate = new Date(eventDate);
      existing.totalSeats = newTotalSeats;
      existing.availableSeats = newTotalSeats - confirmedCount;

      await existing.save({ session });
      return existing;
    },
    async () => {
      const existing = await Event.findById(id);
      if (!existing) {
        throw new AppError('Event not found.', 404);
      }

      const confirmedCount = await Registration.countDocuments({
        eventId: id,
        status: 'Confirmed',
      });

      if (newTotalSeats < confirmedCount) {
        throw new AppError(
          `Total seats cannot be reduced below confirmed registrations (${confirmedCount}).`,
          400
        );
      }

      const delta = newTotalSeats - existing.totalSeats;
      const minRequiredAvailable = delta < 0 ? Math.abs(delta) : 0;

      const updated = await Event.findOneAndUpdate(
        {
          _id: id,
          availableSeats: { $gte: minRequiredAvailable },
        },
        {
          $set: {
            eventName: eventName.trim(),
            description: description.trim(),
            eventDate: new Date(eventDate),
          },
          $inc: {
            totalSeats: delta,
            availableSeats: delta,
          },
        },
        { new: true, runValidators: true }
      );

      if (!updated) {
        throw new AppError(
          'Cannot reduce total seats below current confirmed bookings.',
          409
        );
      }

      return updated;
    }
  );

  res.status(200).json({
    success: true,
    message: 'Event updated successfully.',
    data: {
      event: updatedEvent,
    },
  });
});

const deleteEvent = asyncHandler(async (req, res) => {
  const { id } = req.params;

  await runWithTransactionOrFallback(
    async (session) => {
      const event = await Event.findById(id).session(session);
      if (!event) {
        throw new AppError('Event not found.', 404);
      }

      const confirmedCount = await Registration.countDocuments({
        eventId: id,
        status: 'Confirmed',
      }).session(session);

      if (confirmedCount > 0) {
        throw new AppError(
          `Cannot delete event with ${confirmedCount} confirmed registration(s).`,
          409
        );
      }

      await Registration.deleteMany({ eventId: id, status: 'Cancelled' }).session(session);
      await Event.findByIdAndDelete(id).session(session);
    },
    async () => {
      const event = await Event.findById(id);
      if (!event) {
        throw new AppError('Event not found.', 404);
      }

      const confirmedCount = await Registration.countDocuments({
        eventId: id,
        status: 'Confirmed',
      });

      if (confirmedCount > 0) {
        throw new AppError(
          `Cannot delete event with ${confirmedCount} confirmed registration(s).`,
          409
        );
      }

      await Registration.deleteMany({ eventId: id, status: 'Cancelled' });
      await Event.findByIdAndDelete(id);
    }
  );

  res.status(200).json({
    success: true,
    message: 'Event deleted successfully.',
  });
});

const getEventRegistrations = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const event = await Event.findById(id).lean();
  if (!event) {
    throw new AppError('Event not found.', 404);
  }

  const registrations = await Registration.find({ eventId: id })
    .populate('userId', 'name email role')
    .sort({ registeredAt: -1 })
    .lean();

  const confirmedCount = registrations.filter((r) => r.status === 'Confirmed').length;
  const cancelledCount = registrations.filter((r) => r.status === 'Cancelled').length;

  res.status(200).json({
    success: true,
    data: {
      event,
      confirmedCount,
      cancelledCount,
      remainingSeats: event.availableSeats,
      registrations,
    },
  });
});

module.exports = {
  getEvents,
  getEventById,
  createEvent,
  updateEvent,
  deleteEvent,
  getEventRegistrations,
};
