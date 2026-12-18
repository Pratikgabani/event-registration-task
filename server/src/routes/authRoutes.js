const express = require('express');
const { body } = require('express-validator');
const { register, login, getMe } = require('../controllers/authController');
const { authenticate } = require('../middleware/authMiddleware');
const { validateRequest } = require('../middleware/validate');

const router = express.Router();

router.post(
  '/register',
  [
    body('name')
      .isString()
      .withMessage('Name must be a string.')
      .trim()
      .notEmpty()
      .withMessage('Name is required.')
      .isLength({ max: 100 })
      .withMessage('Name cannot exceed 100 characters.'),
    body('email')
      .isString()
      .withMessage('Email must be a string.')
      .trim()
      .notEmpty()
      .withMessage('Email is required.')
      .isEmail()
      .withMessage('Please provide a valid email address.')
      .isLength({ max: 255 })
      .withMessage('Email cannot exceed 255 characters.'),
    body('password')
      .isString()
      .withMessage('Password must be a string.')
      .isLength({ min: 8, max: 128 })
      .withMessage('Password must be between 8 and 128 characters.'),
  ],
  validateRequest,
  register
);

router.post(
  '/login',
  [
    body('email')
      .isString()
      .withMessage('Email must be a string.')
      .trim()
      .notEmpty()
      .withMessage('Email is required.')
      .isEmail()
      .withMessage('Please provide a valid email address.'),
    body('password')
      .isString()
      .withMessage('Password must be a string.')
      .notEmpty()
      .withMessage('Password is required.'),
  ],
  validateRequest,
  login
);

router.get('/me', authenticate, getMe);

module.exports = router;
