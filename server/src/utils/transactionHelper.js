const mongoose = require('mongoose');
const { supportsTransactions } = require('../config/db');

const isTransientTransactionError = (err) => {
  if (!err) return false;
  if (typeof err.hasErrorLabel === 'function' && err.hasErrorLabel('TransientTransactionError')) {
    return true;
  }
  if (Array.isArray(err.errorLabels) && err.errorLabels.includes('TransientTransactionError')) {
    return true;
  }
  return err.code === 112 || err.codeName === 'WriteConflict';
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Executes `work(session)` inside a MongoDB ACID transaction when supported,
 * automatically retrying transient WriteConflict errors caused by concurrent
 * updates to the same Event/Registration documents.
 * When transactions are unsupported (standalone mongod), falls back to calling
 * `fallbackWork()` which uses atomic conditional updates and compensating rollbacks.
 */
const runWithTransactionOrFallback = async (work, fallbackWork, maxRetries = 6) => {
  if (!supportsTransactions()) {
    return fallbackWork();
  }

  for (let attempt = 1; attempt <= maxRetries; attempt += 1) {
    const session = await mongoose.startSession();
    try {
      session.startTransaction();
      const result = await work(session);
      await session.commitTransaction();
      return result;
    } catch (err) {
      if (session.inTransaction()) {
        await session.abortTransaction();
      }

      if (isTransientTransactionError(err) && attempt < maxRetries) {
        const backoff = 10 * attempt + Math.floor(Math.random() * 20);
        await sleep(backoff);
        continue;
      }
      throw err;
    } finally {
      await session.endSession();
    }
  }
};

module.exports = {
  runWithTransactionOrFallback,
};
