/**
 * Vercel Serverless Function - AI Chat Proxy
 *
 * Runs as a serverless function on Vercel when POST /api/chat is called.
 * API keys are read from Vercel environment variables
 * (Dashboard > Settings > Environment Variables).
 *
 * Security:
 * - CORS is restricted to same-origin (the deployed site itself), localhost,
 *   and any extra origins listed in the ALLOWED_ORIGINS env var
 *   (comma-separated) — no more wildcard "*".
 * - Request body is validated and max_tokens is capped so the endpoint
 *   cannot be abused to drain API credits.
 *
 * For local development, server.js handles this endpoint instead.
 */

const PROVIDERS = {
  glm: {
    url: 'https://api.z.ai/api/coding/paas/v4/chat/completions',
    keyEnv: 'GLM_API_KEY'
  },
  qwen: {
    url: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions',
    keyEnv: 'ALIBABA_API_KEY'
  },
  '9router': {
    url: 'https://9router.masrori.my.id/v1/chat/completions',
    keyEnv: 'ROUTER_API_KEY'
  }
};

const MAX_TOKENS_CAP = 4000;
const MAX_MESSAGES = 30;
const MAX_CONTENT_CHARS = 16000; // total across all messages

function resolveAllowedOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return null;

  // Same-origin: the deployed site itself (production + preview deploys)
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  if (host && origin === 'https://' + host) return origin;

  // Local development
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return origin;

  // Extra origins via env var (comma-separated), e.g. a custom domain
  const extra = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return extra.includes(origin) ? origin : null;
}

export default async function handler(req, res) {
  const allowedOrigin = resolveAllowedOrigin(req);

  if (allowedOrigin) {
    res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  // Handle preflight
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  // Only allow POST
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed. Use POST.' });
  }

  // Reject browser requests from unknown origins
  if (req.headers.origin && !allowedOrigin) {
    return res.status(403).json({ error: 'Origin not allowed' });
  }

  try {
    const { provider, model, messages, max_tokens, temperature } = req.body;

    if (!provider || !model || !messages) {
      return res.status(400).json({ error: 'Missing required fields: provider, model, messages' });
    }

    const providerConfig = PROVIDERS[provider];
    if (!providerConfig) {
      return res.status(400).json({ error: 'Unknown provider: ' + provider });
    }

    if (typeof model !== 'string' || model.length > 128) {
      return res.status(400).json({ error: 'Invalid model' });
    }

    if (
      !Array.isArray(messages) ||
      messages.length === 0 ||
      messages.length > MAX_MESSAGES ||
      !messages.every((m) => m && typeof m.role === 'string' && (typeof m.content === 'string' || Array.isArray(m.content)))
    ) {
      return res.status(400).json({ error: 'Invalid messages format' });
    }

    const totalTextChars = messages.reduce((sum, m) => {
      if (typeof m.content === 'string') return sum + m.content.length;
      if (Array.isArray(m.content)) {
        return sum + m.content.reduce((s, part) => s + (part && typeof part.text === 'string' ? part.text.length : 0), 0);
      }
      return sum;
    }, 0);

    if (totalTextChars > MAX_CONTENT_CHARS) {
      return res.status(400).json({ error: 'Messages too long' });
    }

    const apiKey = process.env[providerConfig.keyEnv];
    if (!apiKey) {
      return res.status(500).json({ error: 'API key not configured for provider: ' + provider });
    }

    const response = await fetch(providerConfig.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + apiKey
      },
      body: JSON.stringify({
        model: model,
        messages: messages,
        stream: false,
        max_tokens: Math.min(Number(max_tokens) || MAX_TOKENS_CAP, MAX_TOKENS_CAP),
        temperature: Math.min(Math.max(Number(temperature) || 0.7, 0), 1)
      })
    });

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json(data);
    }

    return res.status(200).json(data);
  } catch (error) {
    console.error('[Vercel Proxy Error]', error.message);
    return res.status(500).json({ error: 'Internal server error: ' + error.message });
  }
}
