/**
 * Local Development Server for SPK Calculator
 *
 * Serves static files for local development.
 * AI API calls and dynamic model discovery are proxied through this server
 * using api/_providers.js to keep API keys secure and eliminate hardcoded models.
 *
 * Run: npm run dev
 * Then open: http://localhost:3000
 */

require('dotenv').config();
const express = require('express');
const path = require('path');
const {
  getConfiguredProviders,
  getProviderById,
  getModelsCatalog,
  getPublicCatalog
} = require('./api/_providers');

const app = express();
const PORT = process.env.PORT || 3000;

// Parse JSON body for proxy endpoint (support base64 images up to 25MB)
app.use(express.json({ limit: '25mb' }));
app.use(express.urlencoded({ limit: '25mb', extended: true }));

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

// ===== DYNAMIC AI MODELS DISCOVERY ENDPOINT =====
app.get('/api/models', async (req, res) => {
  try {
    const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
    const catalog = await getModelsCatalog({ forceRefresh });
    res.setHeader('Cache-Control', 'no-store');
    return res.json(getPublicCatalog(catalog));
  } catch (error) {
    console.error('[Models Discovery Error]', error.message);
    return res.status(500).json({ error: 'Failed to fetch AI models: ' + error.message });
  }
});

// ===== AI CHAT PROXY ENDPOINT =====
app.post('/api/chat', async (req, res) => {
  try {
    const { provider, model, messages, max_tokens, temperature } = req.body;

    if (!provider || !model || !messages) {
      return res.status(400).json({ error: 'Missing required fields: provider, model, messages' });
    }

    if (typeof model !== 'string' || model.length > 128) {
      return res.status(400).json({ error: 'Invalid model' });
    }

    if (!Array.isArray(messages) || messages.length === 0 || messages.length > 30 ||
        !messages.every((m) => m && typeof m.role === 'string' && (typeof m.content === 'string' || Array.isArray(m.content)))) {
      return res.status(400).json({ error: 'Invalid messages format' });
    }

    const providerConfig = getProviderById(provider);
    if (!providerConfig) {
      return res.status(400).json({ error: 'Provider tidak aktif atau belum dikonfigurasi: ' + provider });
    }

    const response = await fetch(providerConfig.chatUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + providerConfig.apiKey
      },
      body: JSON.stringify({
        model: model,
        messages: messages,
        stream: false,
        max_tokens: Math.min(Number(max_tokens) || 4000, 4000),
        temperature: Math.min(Math.max(Number(temperature) || 0.7, 0), 1)
      })
    });

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json(data);
    }

    return res.json(data);
  } catch (error) {
    console.error('[Proxy Error]', error.message);
    return res.status(500).json({ error: 'Internal server error: ' + error.message });
  }
});

app.listen(PORT, () => {
  const configured = getConfiguredProviders();
  console.log('');
  console.log('========================================');
  console.log('  SPK Calculator - Local Development Server');
  console.log('========================================');
  console.log('');
  console.log('  Server running at: http://localhost:' + PORT);
  console.log('  Active AI providers (' + configured.length + '): ' +
    (configured.length > 0 ? configured.map((p) => p.name).join(', ') : 'none configured in .env'));
  console.log('');
  console.log('  Endpoints:');
  console.log('    GET  http://localhost:' + PORT + '/api/models');
  console.log('    POST http://localhost:' + PORT + '/api/chat');
  console.log('');
  console.log('  Press Ctrl+C to stop');
  console.log('========================================');
  console.log('');

  // Pre-warm dynamic models cache in background so first page load is instant
  if (configured.length > 0) {
    getModelsCatalog({ forceRefresh: false })
      .then((catalog) => {
        console.log('[Models] Ready (' + catalog.totalModels + ' models from ' +
          catalog.providers.filter((p) => p.status === 'ok').length + ' healthy providers, source: ' +
          catalog.cacheSource + ')');
      })
      .catch((err) => {
        console.warn('[Models] Background warm-up failed:', err.message);
      });
  }
});
