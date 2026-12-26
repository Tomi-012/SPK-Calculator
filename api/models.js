/**
 * Vercel Serverless Function - Dynamic AI Models Discovery
 *
 * Fetches suitable chat & vision models live from all configured AI providers
 * (via environment variables), filters out non-chat models, ranks them, and
 * caches the result in memory, /tmp disk cache, and Vercel CDN edge cache.
 *
 * GET /api/models           -> returns cached or freshly fetched catalog
 * GET /api/models?refresh=1 -> forces a live refresh from all active providers
 */

const { getModelsCatalog, getPublicCatalog } = require('./_providers');

function resolveAllowedOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return null;

  const host = req.headers['x-forwarded-host'] || req.headers.host;
  if (host && origin === 'https://' + host) return origin;

  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return origin;

  const extra = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return extra.includes(origin) ? origin : null;
}

module.exports = async function handler(req, res) {
  const allowedOrigin = resolveAllowedOrigin(req);

  if (allowedOrigin) {
    res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed. Use GET.' });
  }

  if (req.headers.origin && !allowedOrigin) {
    return res.status(403).json({ error: 'Origin not allowed' });
  }

  try {
    const forceRefresh = req.query && (req.query.refresh === '1' || req.query.refresh === 'true');
    const catalog = await getModelsCatalog({ forceRefresh });
    const publicCatalog = getPublicCatalog(catalog);

    if (forceRefresh) {
      res.setHeader('Cache-Control', 'no-store');
    } else {
      res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    }

    return res.status(200).json(publicCatalog);
  } catch (error) {
    console.error('[Vercel Models Error]', error.message);
    return res.status(500).json({ error: 'Failed to load AI models: ' + error.message });
  }
};
