const express = require('express');
const app = express();

app.delete('/test/:id', async (req, res) => {
  throw new Error('CastError mock');
});

const server = app.listen(0, async () => {
  const port = server.address().port;
  try {
    const res = await fetch(`http://localhost:${port}/test/rx_123`, { method: 'DELETE' });
    console.log('Response status:', res.status);
    const text = await res.text();
    console.log('Response text:', text);
  } catch (err) {
    console.log('Fetch err:', err.message);
  }
  server.close();
});
