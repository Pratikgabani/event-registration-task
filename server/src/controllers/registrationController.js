const Event = require('../models/Event');
const Registration = require('../models/Registration');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { runWithTransactionOrFallback } = require('../utils/transactionHelper');

const registerForEvent = asyncHandler(async (req, res) => {
  const eventId = req.params.id;
  const userId = req.user.userId;

  const result = await runWithTransactionOrFallback(
    async (session) => {
      const eventExists = await Event.findById(eventId).session(session);
      if (!eventExists) {
        throw new AppError('Event not found.', 404);
      }

      if (new Date(eventExists.eventDate) <= new Date()) {
        throw new AppError('Cannot register for an event that has already passed.', 400);
      }

      const existingReg = await Registration.findOne({ userId, eventId }).session(session);
      if (existingReg && existingReg.status === 'Confirmed') {
        throw new AppError('You are already registered for this event.', 409);
      }

      const updatedEvent = await Event.findOneAndUpdate(
        { _id: eventId, availableSeats: { $gt: 0 } },
        { $inc: { availableSeats: -1 } },
        { new: true, session }
      );

      if (!updatedEvent) {
        throw new AppError('No seats are available for this event.', 409);
      }

      let registration;
      if (existingReg) {
        existingReg.status = 'Confirmed';
        existingReg.registeredAt = new Date();
        await existingReg.save({ session });
        registration = existingReg;
      } else {
        const [created] = await Registration.create(
          [
            {
              userId,
              eventId,
              status: 'Confirmed',
              registeredAt: new Date(),
            },
          ],
          { session }
        );
        registration = created;
      }

      return { registration, event: updatedEvent };
    },
    async () => {
      const eventExists = await Event.findById(eventId);
      if (!eventExists) {
        throw new AppError('Event not found.', 404);
      }

      if (new Date(eventExists.eventDate) <= new Date()) {
        throw new AppError('Cannot register for an event that has already passed.', 400);
      }

      const existingReg = await Registration.findOne({ userId, eventId });
      if (existingReg && existingReg.status === 'Confirmed') {
        throw new AppError('You are already registered for this event.', 409);
      }

      const updatedEvent = await Event.findOneAndUpdate(
        { _id: eventId, availableSeats: { $gt: 0 } },
        { $inc: { availableSeats: -1 } },
        { new: true }
      );

      if (!updatedEvent) {
        throw new AppError('No seats are available for this event.', 409);
      }

      try {
        let registration = await Registration.findOneAndUpdate(
          { userId, eventId, status: 'Cancelled' },
          { $set: { status: 'Confirmed', registeredAt: new Date() } },
          { new: true }
        );

        if (!registration) {
          registration = await Registration.create({
            userId,
            eventId,
            status: 'Confirmed',
            registeredAt: new Date(),
          });
        }

        return { registration, event: updatedEvent };
      } catch (err) {
        await Event.findByIdAndUpdate(eventId, { $inc: { availableSeats: 1 } });
        if (err.code === 11000) {
          throw new AppError('You are already registered for this event.', 409);
        }
        throw err;
      }
    }
  );

  res.status(201).json({
    success: true,
    message: 'Successfully registered for the event.',
    data: result,
  });
});

const getMyRegistrations = asyncHandler(async (req, res) => {
  const registrations = await Registration.find({ userId: req.user.userId })
    .populate('eventId')
    .sort({ registeredAt: -1 })
    .lean();

  res.status(200).json({
    success: true,
    data: {
      registrations,
    },
  });
});

const cancelRegistration = asyncHandler(async (req, res) => {
  const regId = req.params.id;
  const userId = req.user.userId;

  const result = await runWithTransactionOrFallback(
    async (session) => {
      const reg = await Registration.findById(regId).session(session);
      if (!reg) {
        throw new AppError('Registration not found.', 404);
      }

      if (reg.userId.toString() !== userId.toString()) {
        throw new AppError("You are not authorized to cancel another user's registration.", 403);
      }

      if (reg.status !== 'Confirmed') {
        throw new AppError('This registration is already cancelled.', 409);
      }

      const cancelledReg = await Registration.findOneAndUpdate(
        { _id: regId, userId, status: 'Confirmed' },
        { $set: { status: 'Cancelled' } },
        { new: true, session }
      );

      if (!cancelledReg) {
        throw new AppError('This registration is already cancelled.', 409);
      }

      const updatedEvent = await Event.findOneAndUpdate(
        {
          _id: cancelledReg.eventId,
          $expr: { $lt: ['$availableSeats', '$totalSeats'] },
        },
        { $inc: { availableSeats: 1 } },
        { new: true, session }
      );

      if (!updatedEvent) {
        throw new AppError('Failed to restore seat: event capacity bounds exceeded.', 500);
      }

      return { registration: cancelledReg, event: updatedEvent };
    },
    async () => {
      const reg = await Registration.findById(regId);
      if (!reg) {
        throw new AppError('Registration not found.', 404);
      }

      if (reg.userId.toString() !== userId.toString()) {
        throw new AppError("You are not authorized to cancel another user's registration.", 403);
      }

      const cancelledReg = await Registration.findOneAndUpdate(
        { _id: regId, userId, status: 'Confirmed' },
        { $set: { status: 'Cancelled' } },
        { new: true }
      );

      if (!cancelledReg) {
        throw new AppError('This registration is already cancelled.', 409);
      }

      const updatedEvent = await Event.findOneAndUpdate(
        {
          _id: cancelledReg.eventId,
          $expr: { $lt: ['$availableSeats', '$totalSeats'] },
        },
        { $inc: { availableSeats: 1 } },
        { new: true }
      );

      if (!updatedEvent) {
        await Registration.findByIdAndUpdate(regId, { $set: { status: 'Confirmed' } });
        throw new AppError('Failed to restore seat: event capacity bounds exceeded.', 500);
      }

      return { registration: cancelledReg, event: updatedEvent };
    }
  );

  res.status(200).json({
    success: true,
    message: 'Registration cancelled and seat restored.',
    data: result,
  });
});

module.exports = {
  registerForEvent,
  getMyRegistrations,
  cancelRegistration,
};
