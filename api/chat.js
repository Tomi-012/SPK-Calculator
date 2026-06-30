/**
 * Vercel Serverless Function - AI Chat Proxy
 *
 * This file runs as a serverless function on Vercel when POST /api/chat is called.
 * It reads API keys from Vercel's environment variables (set in Dashboard > Settings > Environment Variables).
 *
 * For local development, server.js handles this endpoint instead.
 */

export default async function handler(req, res) {
  // CORS headers for all responses
  res.setHeader('Access-Control-Allow-Origin', '*');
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

  try {
    const { provider, model, messages, max_tokens, temperature } = req.body;

    if (!provider || !model || !messages) {
      return res.status(400).json({ error: 'Missing required fields: provider, model, messages' });
    }

    let apiUrl, apiKey;

    if (provider === 'glm') {
      apiUrl = 'https://api.z.ai/api/coding/paas/v4/chat/completions';
      apiKey = process.env.GLM_API_KEY;
    } else if (provider === 'qwen') {
      apiUrl = 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions';
      apiKey = process.env.ALIBABA_API_KEY;
    } else {
      return res.status(400).json({ error: 'Unknown provider: ' + provider });
    }

    if (!apiKey) {
      return res.status(500).json({ error: 'API key not configured for provider: ' + provider });
    }

    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + apiKey
      },
      body: JSON.stringify({
        model: model,
        messages: messages,
        max_tokens: max_tokens || 4000,
        temperature: temperature || 0.7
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
