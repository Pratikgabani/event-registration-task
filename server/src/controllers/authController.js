const jwt = require('jsonwebtoken');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

const signToken = (user) => {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new AppError('Server authentication configuration error.', 500);
  }
  return jwt.sign(
    { userId: user._id.toString(), role: user.role },
    secret,
    { expiresIn: process.env.JWT_EXPIRES_IN || '1d' }
  );
};

const register = asyncHandler(async (req, res) => {
  if (req.body.role !== undefined && req.body.role !== 'User') {
    throw new AppError('Public registration cannot assign privileged roles.', 403);
  }

  const { name, email, password } = req.body;
  const normalizedEmail = email.trim().toLowerCase();

  const existingUser = await User.findOne({ email: normalizedEmail });
  if (existingUser) {
    throw new AppError('An account with this email already exists.', 409);
  }

  const user = await User.create({
    name: name.trim(),
    email: normalizedEmail,
    password,
    role: 'User',
  });

  const token = signToken(user);

  res.status(201).json({
    success: true,
    message: 'Account registered successfully.',
    data: {
      token,
      user: user.toSafeObject(),
    },
  });
});

const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const normalizedEmail = email.trim().toLowerCase();

  const user = await User.findOne({ email: normalizedEmail }).select('+password');
  if (!user) {
    throw new AppError('Invalid email or password.', 401);
  }

  const isPasswordValid = await user.comparePassword(password);
  if (!isPasswordValid) {
    throw new AppError('Invalid email or password.', 401);
  }

  const token = signToken(user);

  res.status(200).json({
    success: true,
    message: 'Logged in successfully.',
    data: {
      token,
      user: user.toSafeObject(),
    },
  });
});

const getMe = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.userId);
  if (!user) {
    throw new AppError('User not found.', 404);
  }

  res.status(200).json({
    success: true,
    data: {
      user: user.toSafeObject(),
    },
  });
});

module.exports = {
  register,
  login,
  getMe,
};
