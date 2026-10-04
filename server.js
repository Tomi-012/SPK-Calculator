/**
 * Local Development Server for SPK Calculator
 * 
 * Serves static files for local development.
 * AI API calls are proxied through this server to keep API keys secure.
 * 
 * Run: npm run dev
 * Then open: http://localhost:3000
 */

require('dotenv').config();
const express = require('express');
const path = require('path');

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

// ===== AI CHAT PROXY ENDPOINT =====
const GLM_API_URL = 'https://api.z.ai/api/coding/paas/v4/chat/completions';
const QWEN_API_BASE = 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1';
const ROUTER_API_BASE = 'https://9router.masrori.my.id/v1';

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

    let apiUrl, apiKey;

    if (provider === 'glm') {
      apiUrl = GLM_API_URL;
      apiKey = process.env.GLM_API_KEY;
    } else if (provider === 'qwen') {
      apiUrl = QWEN_API_BASE + '/chat/completions';
      apiKey = process.env.ALIBABA_API_KEY;
    } else if (provider === '9router') {
      apiUrl = ROUTER_API_BASE + '/chat/completions';
      apiKey = process.env.ROUTER_API_KEY;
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
  console.log('  AI Chat (API keys secured in .env, proxied via /api/chat):');
  console.log('    http://localhost:' + PORT + '/methods/saw-ai.html');
  console.log('    http://localhost:' + PORT + '/methods/wp-ai.html');
  console.log('    http://localhost:' + PORT + '/methods/ahp-ai.html');
  console.log('    etc.');
  console.log('');
  console.log('  Press Ctrl+C to stop');
  console.log('========================================');
  console.log('');
});
