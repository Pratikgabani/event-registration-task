const express = require('express');
const {
  getMyRegistrations,
  cancelRegistration,
} = require('../controllers/registrationController');
const { authenticate } = require('../middleware/authMiddleware');
const { validateObjectId } = require('../middleware/validate');

const router = express.Router();

router.get('/my', authenticate, getMyRegistrations);
router.delete('/:id', authenticate, validateObjectId('id'), cancelRegistration);

module.exports = router;
