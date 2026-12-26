/**
 * Local Development Server for SPK Calculator
 *
 * Serves static web files with security headers & sensitive-file blocking,
 * and proxies hardened AI endpoints (/api/models, /api/chat) using
 * api/_providers.js, api/_prompts.js, and api/_security.js.
 *
 * Run: npm run dev
 * Then open: http://localhost:3000
 */

require('dotenv').config({ quiet: true, fast: true });
const express = require('express');
const path = require('path');
const {
  getConfiguredProviders,
  getProviderById,
  getModelsCatalog,
  getPublicCatalog
} = require('./api/_providers');
const {
  resolveAllowedOrigin,
  applySecurityHeaders,
  checkChatRateLimit,
  checkModelsRateLimit,
  validateAndBuildSafeMessages,
  sanitizeModelOutput,
  sanitizeUpstreamError,
  isBlockedStaticPath
} = require('./api/_security');

const app = express();
const PORT = process.env.PORT || 3000;

app.disable('x-powered-by');

// Parse JSON body (supports base64 images up to 10MB payload)
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));

// Global security headers middleware
app.use((req, res, next) => {
  applySecurityHeaders(res, req.path.startsWith('/api/'));
  next();
});

// ===== DYNAMIC AI MODELS DISCOVERY ENDPOINT =====
app.get('/api/models', async (req, res) => {
  const allowedOrigin = resolveAllowedOrigin(req);
  if (req.headers.origin && !allowedOrigin) {
    return res.status(403).json({ error: 'Origin not allowed' });
  }

  const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
  const rateCheck = checkModelsRateLimit(req, forceRefresh);
  if (!rateCheck.allowed) {
    res.setHeader('Retry-After', String(rateCheck.retryAfterSec));
    return res.status(429).json({ error: rateCheck.message });
  }

  try {
    const catalog = await getModelsCatalog({ forceRefresh });
    res.setHeader('Cache-Control', 'no-store');
    return res.json(getPublicCatalog(catalog));
  } catch (error) {
    console.error('[Models Discovery Error]', error.message);
    return res.status(500).json({ error: 'Gagal memuat daftar model AI.' });
  }
});

// ===== HARDENED AI CHAT PROXY ENDPOINT =====
app.post('/api/chat', async (req, res) => {
  const allowedOrigin = resolveAllowedOrigin(req);
  if (req.headers.origin && !allowedOrigin) {
    return res.status(403).json({ error: 'Origin not allowed' });
  }

  const rateCheck = checkChatRateLimit(req);
  if (!rateCheck.allowed) {
    res.setHeader('Retry-After', String(rateCheck.retryAfterSec));
    return res.status(429).json({ error: rateCheck.message });
  }

  try {
    const validated = validateAndBuildSafeMessages(req.body);
    if (!validated.ok) {
      if (validated.blockedReason) {
        console.warn('[AI Security] Blocked request:', validated.blockedReason);
      }
      return res.status(validated.status || 400).json({ error: validated.error });
    }

    const providerConfig = getProviderById(validated.provider);
    if (!providerConfig) {
      return res.status(400).json({ error: 'Provider tidak aktif atau belum dikonfigurasi.' });
    }

    const response = await fetch(providerConfig.chatUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + providerConfig.apiKey
      },
      body: JSON.stringify({
        model: validated.model,
        messages: validated.messages,
        stream: false,
        max_tokens: validated.max_tokens,
        temperature: validated.temperature
      })
    });

    const data = await response.json().catch(() => null);

    if (!response.ok) {
      console.warn('[Proxy Upstream Error]', providerConfig.id, validated.model, response.status);
      return res.status(response.status).json({
        error: sanitizeUpstreamError(response.status, providerConfig.name)
      });
    }

    const rawContent = data?.choices?.[0]?.message?.content;
    const safeContent = sanitizeModelOutput(typeof rawContent === 'string' ? rawContent : '');

    return res.json({
      choices: [
        {
          message: {
            role: 'assistant',
            content: safeContent
          }
        }
      ]
    });
  } catch (error) {
    console.error('[Proxy Error]', error.message);
    return res.status(500).json({ error: 'Terjadi kesalahan internal saat menghubungi layanan AI.' });
  }
});

// Block direct static access to backend source, configs, .env, caches, and dotfiles
app.use((req, res, next) => {
  if (isBlockedStaticPath(req.path)) {
    return res.status(404).end();
  }
  next();
});

// Serve static web files — disable cache for dev (always get latest files)
app.use(express.static(path.join(__dirname), {
  dotfiles: 'deny',
  etag: false,
  lastModified: false,
  setHeaders: (res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
  }
}));

// Express 5 centralized error handler (prevents raw HTML stack traces on malformed JSON or oversized payloads)
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err && (err.type === 'entity.too.large' || err.status === 413)) {
    return res.status(413).json({ error: 'Ukuran payload melebihi batas maksimal (10MB).' });
  }
  if (err && (err.type === 'entity.parse.failed' || err.status === 400)) {
    return res.status(400).json({ error: 'Format JSON tidak valid.' });
  }
  console.error('[Server Error]', err && err.message ? err.message : err);
  return res.status(500).json({ error: 'Terjadi kesalahan internal server.' });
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
  console.log('  Security: Server-side prompts, prompt-injection shield, rate limiting, CSP active');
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
        console.log('[Models] Ready (' + catalog.totalModels + ' verified models from ' +
          catalog.providers.filter((p) => p.status === 'ok').length + ' healthy providers, source: ' +
          catalog.cacheSource + ')');
      })
      .catch((err) => {
        console.warn('[Models] Background warm-up failed:', err.message);
      });
  }
});
