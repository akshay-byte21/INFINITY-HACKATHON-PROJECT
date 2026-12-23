const db = require('../backend/database');
const app = require('../backend/server');

module.exports = async (req, res) => {
  try {
    await db.ready;
  } catch (err) {
    console.error('Database initialization error in Vercel function:', err);
    return res.status(500).json({ error: 'Database initialization failed' });
  }
  return app(req, res);
};
