require('dotenv').config();
const app = require('./app');
const { connectDB, supportsTransactions } = require('./config/db');

const PORT = Number(process.env.PORT) || 5000;

const startServer = async () => {
  try {
    await connectDB();
    console.log(
      `MongoDB connected (transactions supported: ${supportsTransactions() ? 'yes' : 'no — using atomic conditional fallback'})`
    );

    app.listen(PORT, () => {
      console.log(`Server listening on port ${PORT}`);
    });
  } catch (err) {
    console.error('Failed to start server:', err.message);
    process.exit(1);
  }
};

startServer();
