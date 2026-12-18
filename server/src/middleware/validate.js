const { validationResult } = require('express-validator');
const mongoose = require('mongoose');
const AppError = require('../utils/AppError');

const validateRequest = (req, res, next) => {
  const result = validationResult(req);
  if (!result.isEmpty()) {
    const errors = result.array().map((err) => ({
      field: err.path || err.param,
      message: err.msg,
    }));
    return next(new AppError(errors[0].message, 400, errors));
  }
  return next();
};

const validateObjectId = (paramName = 'id') => (req, res, next) => {
  const id = req.params[paramName];
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return next(new AppError(`Invalid ${paramName} format.`, 400));
  }
  return next();
};

module.exports = {
  validateRequest,
  validateObjectId,
};
