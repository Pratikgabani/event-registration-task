const jwt = require('jsonwebtoken');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

const authenticate = asyncHandler(async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new AppError('Authentication required. Please provide a valid token.', 401);
  }

  const token = authHeader.split(' ')[1];
  if (!token) {
    throw new AppError('Authentication required. Please provide a valid token.', 401);
  }

  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new AppError('Server authentication configuration error.', 500);
  }

  let decoded;
  try {
    decoded = jwt.verify(token, secret);
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      throw new AppError('Session expired. Please sign in again.', 401);
    }
    throw new AppError('Invalid authentication token.', 401);
  }

  const user = await User.findById(decoded.userId).select('_id name email role');
  if (!user) {
    throw new AppError('User belonging to this token no longer exists.', 401);
  }

  req.user = {
    userId: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
  };

  next();
});

const requireAdmin = (req, res, next) => {
  if (!req.user || req.user.role !== 'Admin') {
    return next(new AppError('Access denied. Admin privileges required.', 403));
  }
  return next();
};

const requireUser = (req, res, next) => {
  if (!req.user || req.user.role !== 'User') {
    return next(new AppError('Only normal User accounts can perform this action.', 403));
  }
  return next();
};

module.exports = {
  authenticate,
  requireAdmin,
  requireUser,
};
