const mongoose = require('mongoose');

const eventSchema = new mongoose.Schema(
  {
    eventName: {
      type: String,
      required: [true, 'Event name is required'],
      trim: true,
      maxlength: [150, 'Event name cannot exceed 150 characters'],
    },
    description: {
      type: String,
      required: [true, 'Description is required'],
      trim: true,
      maxlength: [2000, 'Description cannot exceed 2000 characters'],
    },
    eventDate: {
      type: Date,
      required: [true, 'Event date is required'],
    },
    totalSeats: {
      type: Number,
      required: [true, 'Total seats is required'],
      min: [1, 'Total seats must be at least 1'],
      validate: {
        validator: Number.isInteger,
        message: 'Total seats must be a positive integer',
      },
    },
    availableSeats: {
      type: Number,
      required: [true, 'Available seats is required'],
      min: [0, 'Available seats cannot be negative'],
      validate: [
        {
          validator: Number.isInteger,
          message: 'Available seats must be an integer',
        },
        {
          validator: function validateBounds(value) {
            return value <= this.totalSeats;
          },
          message: 'Available seats cannot exceed total seats',
        },
      ],
    },
  },
  {
    timestamps: true,
  }
);

eventSchema.index({ eventDate: 1 });
eventSchema.index({ eventName: 1 });

module.exports = mongoose.model('Event', eventSchema);
