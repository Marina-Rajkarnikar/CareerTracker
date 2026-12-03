// Loads environment variables from server/.env (if present); real values are never committed.
require('dotenv').config();

const express = require('express');

const app = express();
const PORT = process.env.PORT || 3000;

// Health check: reports that the server is up.
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
});
