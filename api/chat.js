/**
 * Vercel Serverless Function - Hardened AI Chat Proxy
 *
 * Security controls enforced on every request:
 * - Strict CORS / same-origin validation + security headers
 * - Per-IP sliding-window rate limiting
 * - Server-enforced SPK system prompts (client cannot inject/override system role)
 * - Prompt injection, jailbreak, & prompt extraction detection
 * - Multimodal image SSRF prevention (strict base64 data-URL allowlist only)
 * - Output leakage redaction & raw HTML/script stripping
 * - Sanitized upstream error responses (no internal detail leaks)
 */

const { getProviderById } = require('./_providers');
const {
  resolveAllowedOrigin,
  applySecurityHeaders,
  checkChatRateLimit,
  validateAndBuildSafeMessages,
  sanitizeModelOutput,
  sanitizeUpstreamError
} = require('./_security');

module.exports = async function handler(req, res) {
  applySecurityHeaders(res, true);
  const allowedOrigin = resolveAllowedOrigin(req);

  if (allowedOrigin) {
    res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed. Use POST.' });
  }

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
      console.warn('[Vercel Proxy Upstream Error]', providerConfig.id, validated.model, response.status);
      return res.status(response.status).json({
        error: sanitizeUpstreamError(response.status, providerConfig.name)
      });
    }

    const rawContent = data?.choices?.[0]?.message?.content;
    const safeContent = sanitizeModelOutput(typeof rawContent === 'string' ? rawContent : '');

    return res.status(200).json({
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
    console.error('[Vercel Proxy Error]', error.message);
    return res.status(500).json({ error: 'Terjadi kesalahan internal saat menghubungi layanan AI.' });
  }
};
