const dns = require('dns');
const mongoose = require('mongoose');

let transactionsSupported = false;

/**
 * Inspects the active MongoDB connection topology to determine if
 * multi-document ACID transactions are supported (Replica Set or mongos).
 */
const detectTransactionSupport = async () => {
  try {
    const admin = mongoose.connection.db.admin();
    const info = await admin.command({ hello: 1 });
    transactionsSupported = Boolean(info.setName || info.msg === 'isdbgrid');
  } catch {
    transactionsSupported = false;
  }
  return transactionsSupported;
};

const connectDB = async (uri) => {
  const mongoUri = uri || process.env.MONGO_URI;
  if (!mongoUri) {
    throw new Error('MONGO_URI environment variable is not defined.');
  }

  let conn;
  try {
    conn = await mongoose.connect(mongoUri);
  } catch (err) {
    const isSrvDnsError =
      mongoUri.startsWith('mongodb+srv://') &&
      /querySrv\s+(ECONNREFUSED|ETIMEOUT|EREFUSED)/i.test(err.message || '');

    if (!isSrvDnsError) {
      throw err;
    }

    // Windows / ISP DNS resolvers sometimes refuse Node c-ares SRV lookups.
    // Retry using public DNS resolvers before failing.
    const fallbackDns = process.env.DNS_SERVERS
      ? process.env.DNS_SERVERS.split(',').map((s) => s.trim()).filter(Boolean)
      : ['8.8.8.8', '1.1.1.1'];
    dns.setServers(fallbackDns);
    await mongoose.disconnect().catch(() => {});
    conn = await mongoose.connect(mongoUri);
  }

  await detectTransactionSupport();
  return conn;
};

const supportsTransactions = () => transactionsSupported;

const setTransactionsSupported = (value) => {
  transactionsSupported = Boolean(value);
};

module.exports = {
  connectDB,
  detectTransactionSupport,
  supportsTransactions,
  setTransactionsSupported,
};
