/**
 * Vercel Serverless Function - Dynamic AI Models Discovery
 *
 * Fetches & verifies suitable chat/vision models live from all configured AI
 * providers, caches the result, and enforces origin/CORS, rate limits, refresh
 * cooldown (anti-amplification), and security headers.
 */

const { getModelsCatalog, getPublicCatalog } = require('./_providers');
const {
  resolveAllowedOrigin,
  applySecurityHeaders,
  checkModelsRateLimit
} = require('./_security');

module.exports = async function handler(req, res) {
  applySecurityHeaders(res, true);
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

  const forceRefresh = req.query && (req.query.refresh === '1' || req.query.refresh === 'true');
  const rateCheck = checkModelsRateLimit(req, forceRefresh);
  if (!rateCheck.allowed) {
    res.setHeader('Retry-After', String(rateCheck.retryAfterSec));
    return res.status(429).json({ error: rateCheck.message });
  }

  try {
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
    return res.status(500).json({ error: 'Gagal memuat daftar model AI.' });
  }
};
