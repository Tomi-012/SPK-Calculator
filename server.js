/**
 * Local Development Server for SPK Calculator
 * 
 * Serves static files for local development.
 * AI features run client-side (direct API calls to GLM/Qwen).
 * 
 * Run: npm run dev
 * Then open: http://localhost:3000
 */

const express = require('express');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// Serve static files — disable cache for dev (always get latest files)
app.use(express.static(path.join(__dirname), {
  etag: false,
  lastModified: false,
  setHeaders: (res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
  }
}));

app.listen(PORT, () => {
  console.log('');
  console.log('========================================');
  console.log('  SPK Calculator - Local Development Server');
  console.log('========================================');
  console.log('');
  console.log('  Server running at: http://localhost:' + PORT);
  console.log('');
  console.log('  Methods:');
  console.log('    http://localhost:' + PORT + '/methods/saw.html');
  console.log('    http://localhost:' + PORT + '/methods/wp.html');
  console.log('    http://localhost:' + PORT + '/methods/ahp.html');
  console.log('    http://localhost:' + PORT + '/methods/topsis.html');
  console.log('    http://localhost:' + PORT + '/methods/moora.html');
  console.log('    http://localhost:' + PORT + '/methods/vikor.html');
  console.log('    http://localhost:' + PORT + '/methods/promethee.html');
  console.log('    http://localhost:' + PORT + '/methods/electre.html');
  console.log('    http://localhost:' + PORT + '/methods/waspas.html');
  console.log('    http://localhost:' + PORT + '/methods/smart.html');
  console.log('');
  console.log('  AI Chat (hardcoded API keys, direct browser calls):');
  console.log('    http://localhost:' + PORT + '/methods/saw-ai.html');
  console.log('    http://localhost:' + PORT + '/methods/wp-ai.html');
  console.log('    http://localhost:' + PORT + '/methods/ahp-ai.html');
  console.log('    etc.');
  console.log('');
  console.log('  Press Ctrl+C to stop');
  console.log('========================================');
  console.log('');
});
