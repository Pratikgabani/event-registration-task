const express = require('express');
const { body } = require('express-validator');
const {
  getEvents,
  getEventById,
  createEvent,
  updateEvent,
  deleteEvent,
  getEventRegistrations,
} = require('../controllers/eventController');
const { registerForEvent } = require('../controllers/registrationController');
const { authenticate, requireAdmin, requireUser } = require('../middleware/authMiddleware');
const { validateRequest, validateObjectId } = require('../middleware/validate');

const router = express.Router();

const eventValidationRules = (requireFutureDate = false) => [
  body('eventName')
    .isString()
    .withMessage('Event name must be a string.')
    .trim()
    .notEmpty()
    .withMessage('Event name is required.')
    .isLength({ max: 150 })
    .withMessage('Event name cannot exceed 150 characters.'),
  body('description')
    .isString()
    .withMessage('Description must be a string.')
    .trim()
    .notEmpty()
    .withMessage('Description is required.')
    .isLength({ max: 2000 })
    .withMessage('Description cannot exceed 2000 characters.'),
  body('eventDate')
    .notEmpty()
    .withMessage('Event date is required.')
    .isISO8601()
    .withMessage('Event date must be a valid ISO-8601 date.')
    .custom((value) => {
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) {
        throw new Error('Invalid event date.');
      }
      if (requireFutureDate && date.getTime() <= Date.now()) {
        throw new Error('Event date must be in the future.');
      }
      return true;
    }),
  body('totalSeats')
    .notEmpty()
    .withMessage('Total seats is required.')
    .custom((value) => {
      const num = Number(value);
      if (!Number.isInteger(num) || num < 1 || num > 1000000) {
        throw new Error('Total seats must be a positive integer (1 to 1,000,000).');
      }
      return true;
    }),
];

router.get('/', getEvents);
router.get('/:id', validateObjectId('id'), getEventById);

router.post(
  '/',
  authenticate,
  requireAdmin,
  eventValidationRules(true),
  validateRequest,
  createEvent
);

router.put(
  '/:id',
  authenticate,
  requireAdmin,
  validateObjectId('id'),
  eventValidationRules(false),
  validateRequest,
  updateEvent
);

router.delete('/:id', authenticate, requireAdmin, validateObjectId('id'), deleteEvent);

router.get(
  '/:id/registrations',
  authenticate,
  requireAdmin,
  validateObjectId('id'),
  getEventRegistrations
);

router.post(
  '/:id/register',
  authenticate,
  requireUser,
  validateObjectId('id'),
  registerForEvent
);

module.exports = router;
