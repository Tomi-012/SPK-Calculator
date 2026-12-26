/**
 * Dynamic AI Provider & Model Discovery Engine (with Live Readiness Verification)
 *
 * Zero hardcoded model lists. Providers are discovered dynamically from
 * environment variables, suitable chat/vision models are fetched live from each
 * active provider's OpenAI-compatible `/models` endpoint, verified for actual
 * chat readiness & latency in parallel, ranked fastest-first, and persisted in
 * memory + disk cache (and browser localStorage).
 *
 * Supported env configuration methods (combinable):
 * 1. Dynamic pattern:
 *      AI_PROVIDER_<SLUG>_BASE_URL=https://api.example.com/v1
 *      AI_PROVIDER_<SLUG>_API_KEY=sk-...
 *      AI_PROVIDER_<SLUG>_NAME=Display Name          (optional)
 *      AI_PROVIDER_<SLUG>_MODELS_URL=...             (optional)
 *      AI_PROVIDER_<SLUG>_CHAT_URL=...               (optional)
 *      AI_PROVIDER_<SLUG>_PRIORITY=50                (optional)
 * 2. JSON array:
 *      AI_PROVIDERS=[{"id":"groq","name":"Groq","baseUrl":"https://api.groq.com/openai/v1","apiKeyEnv":"GROQ_API_KEY"}]
 * 3. Standard built-in env keys (backward-compatible):
 *      ROUTER_API_KEY  (+ optional ROUTER_BASE_URL, ROUTER_PROVIDER_NAME)
 *      ALIBABA_API_KEY (+ optional ALIBABA_BASE_URL, ALIBABA_PROVIDER_NAME)
 *      GLM_API_KEY     (+ optional GLM_BASE_URL, GLM_MODELS_URL, GLM_PROVIDER_NAME)
 */

const fs = require('fs');
const path = require('path');

const DEFAULT_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const FETCH_MODELS_TIMEOUT_MS = 7000;
const PROBE_TIMEOUT_MS = process.env.VERCEL ? 4000 : 5000;
const PROBE_CONCURRENCY = process.env.VERCEL ? 28 : 24;
const PROBE_MAX_PER_PROVIDER = 60;

// In-memory cache + in-flight deduplication
let memoryCache = null;
let pendingFetch = null;

// ===== PROVIDER REGISTRY (ENV-DRIVEN) =====

function normalizeBaseUrl(url) {
  return String(url || '').trim().replace(/\/+$/, '');
}

function buildChatUrl(baseUrl, explicitChatUrl) {
  if (explicitChatUrl) return explicitChatUrl.trim();
  const base = normalizeBaseUrl(baseUrl);
  if (!base) return '';
  if (base.endsWith('/chat/completions')) return base;
  return base + '/chat/completions';
}

function buildModelsUrls(baseUrl, explicitModelsUrl, extraFallbackUrls) {
  const urls = [];
  if (explicitModelsUrl) {
    urls.push(explicitModelsUrl.trim());
  }
  const base = normalizeBaseUrl(baseUrl);
  if (base) {
    const cleanBase = base.replace(/\/chat\/completions$/, '');
    urls.push(cleanBase + '/models');
  }
  if (Array.isArray(extraFallbackUrls)) {
    for (const u of extraFallbackUrls) {
      if (u && !urls.includes(u)) urls.push(u);
    }
  }
  return Array.from(new Set(urls.filter(Boolean)));
}

function formatSlugName(slug) {
  return slug
    .toLowerCase()
    .split(/[_-]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

function getConfiguredProviders() {
  const providerMap = new Map();

  // 1. Standard env conventions (only registered when API key is configured)
  const standardDefs = [
    {
      id: '9router',
      name: process.env.ROUTER_PROVIDER_NAME || '9Router (Multi-Provider)',
      baseUrl: process.env.ROUTER_BASE_URL || 'https://9router.masrori.my.id/v1',
      modelsUrl: process.env.ROUTER_MODELS_URL || '',
      chatUrl: process.env.ROUTER_CHAT_URL || '',
      apiKey: process.env.ROUTER_API_KEY || '',
      priority: 10
    },
    {
      id: 'qwen',
      name: process.env.ALIBABA_PROVIDER_NAME || 'Alibaba Qwen (DashScope)',
      baseUrl: process.env.ALIBABA_BASE_URL || 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1',
      modelsUrl: process.env.ALIBABA_MODELS_URL || '',
      chatUrl: process.env.ALIBABA_CHAT_URL || '',
      apiKey: process.env.ALIBABA_API_KEY || '',
      priority: 20
    },
    {
      id: 'glm',
      name: process.env.GLM_PROVIDER_NAME || 'GLM (Z.AI)',
      baseUrl: process.env.GLM_BASE_URL || 'https://api.z.ai/api/coding/paas/v4',
      modelsUrl: process.env.GLM_MODELS_URL || '',
      fallbackModelsUrls: ['https://api.z.ai/api/paas/v4/models'],
      chatUrl: process.env.GLM_CHAT_URL || '',
      apiKey: process.env.GLM_API_KEY || '',
      priority: 30
    }
  ];

  for (const def of standardDefs) {
    if (!def.apiKey || !def.apiKey.trim()) continue;
    providerMap.set(def.id, {
      id: def.id,
      name: def.name,
      baseUrl: normalizeBaseUrl(def.baseUrl),
      chatUrl: buildChatUrl(def.baseUrl, def.chatUrl),
      modelsUrls: buildModelsUrls(def.baseUrl, def.modelsUrl, def.fallbackModelsUrls),
      apiKey: def.apiKey.trim(),
      priority: def.priority
    });
  }

  // 2. Dynamic AI_PROVIDER_<SLUG>_* pattern
  const slugSet = new Set();
  for (const key of Object.keys(process.env)) {
    const match = key.match(/^AI_PROVIDER_([A-Z0-9_]+)_(BASE_URL|API_KEY|CHAT_URL)$/);
    if (match) {
      slugSet.add(match[1]);
    }
  }

  for (const slug of slugSet) {
    const apiKey = (process.env[`AI_PROVIDER_${slug}_API_KEY`] || '').trim();
    const baseUrl = normalizeBaseUrl(process.env[`AI_PROVIDER_${slug}_BASE_URL`] || '');
    const chatUrl = (process.env[`AI_PROVIDER_${slug}_CHAT_URL`] || '').trim();
    const modelsUrl = (process.env[`AI_PROVIDER_${slug}_MODELS_URL`] || '').trim();
    if (!apiKey || (!baseUrl && !chatUrl)) continue;

    const id = slug.toLowerCase().replace(/_/g, '-');
    const name = (process.env[`AI_PROVIDER_${slug}_NAME`] || formatSlugName(slug)).trim();
    const priority = Number(process.env[`AI_PROVIDER_${slug}_PRIORITY`]) || 50;

    providerMap.set(id, {
      id,
      name,
      baseUrl,
      chatUrl: buildChatUrl(baseUrl, chatUrl),
      modelsUrls: buildModelsUrls(baseUrl, modelsUrl),
      apiKey,
      priority
    });
  }

  // 3. Optional JSON list via AI_PROVIDERS env var
  if (process.env.AI_PROVIDERS) {
    try {
      const parsed = JSON.parse(process.env.AI_PROVIDERS);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (!item || typeof item !== 'object') continue;
          const id = String(item.id || '').trim().toLowerCase();
          const apiKey = String(item.apiKey || (item.apiKeyEnv ? process.env[item.apiKeyEnv] : '') || '').trim();
          const baseUrl = normalizeBaseUrl(item.baseUrl || '');
          const chatUrl = String(item.chatUrl || '').trim();
          const modelsUrl = String(item.modelsUrl || '').trim();
          if (!id || !apiKey || (!baseUrl && !chatUrl)) continue;

          providerMap.set(id, {
            id,
            name: String(item.name || formatSlugName(id)).trim(),
            baseUrl,
            chatUrl: buildChatUrl(baseUrl, chatUrl),
            modelsUrls: buildModelsUrls(baseUrl, modelsUrl),
            apiKey,
            priority: Number(item.priority) || 40
          });
        }
      }
    } catch (err) {
      console.warn('[Providers] Failed to parse AI_PROVIDERS JSON:', err.message);
    }
  }

  return Array.from(providerMap.values()).sort((a, b) => a.priority - b.priority || a.id.localeCompare(b.id));
}

function getProviderById(providerId) {
  if (!providerId || typeof providerId !== 'string') return null;
  const target = providerId.trim().toLowerCase();
  const providers = getConfiguredProviders();
  return providers.find((p) => p.id.toLowerCase() === target) || null;
}

// ===== MODEL FILTERING & CAPABILITY CLASSIFICATION =====

// Non-chat modalities / utility models unsuitable for SPK text/math chat
const EXCLUDED_MODEL_PATTERNS = [
  /(^|[-_/:])(embed(ding)?s?|text-embedding|bge|e5|gte)([-_/:]|$)/i,
  /(^|[-_/:])(tts|asr|whisper|audio|speech|realtime|s2s|livetranslate|tingwu|transcribe|voice|playai|orpheus)([-_/:]|$)/i,
  /(^|[-_/:])(image|img|dall-e|flux|sdxl|stable-diffusion|midjourney|sora|video|t2i|i2v|t2v|wan\d[\d.]*|z-image|cogview|kolors|imagen)([-_/:]|$)/i,
  /(^|[-_/:])(rerank(er)?|moderation|content-safety|guard|safeguard|shield|mt|translate|ocr|decision-model|ccai|classifier)([-_/:]|$)/i
];

// Heuristic vision indicators when provider API does not expose explicit capabilities metadata
const VISION_HINT_PATTERN = /(^|[-_/:])(vl|vision|omni|4\.?6v|4\.?5v|4v|pixtral|llava|qvq)([-_/:]|$)|(gemini|claude|gpt-4o|gpt-5|gpt-6|llama-4-scout|llama-4-maverick)/i;

// Heuristic reasoning indicators
const REASONING_HINT_PATTERN = /(^|[-_/:])(thinking|reasoner|reasoning|qwq|r1|o1|o3|o4)([-_/:]|$)/i;

// Speed/efficiency hint for candidate prioritization
const FAST_HINT_PATTERN = /(^|[-_/:])(flash|mini|lite|turbo|fast|haiku|air|instant|lightning)([-_/:]|$)/i;

// Date snapshot suffix (e.g. -2026-03-15, -0902, -1214)
const DATE_SUFFIX_RE = /(-\d{4}-\d{2}-\d{2}|-(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01]))$/;

function isSuitableChatModel(rawItem, id) {
  if (!id || id.length > 128) return false;
  if (rawItem && rawItem.active === false) return false;

  const itemType = String(rawItem.type || rawItem.mode || '').toLowerCase();
  if (itemType && /(embed|audio|image|video|tts|asr|rerank|moderation|speech)/.test(itemType)) {
    return false;
  }

  const caps = rawItem.capabilities && typeof rawItem.capabilities === 'object' ? rawItem.capabilities : null;
  if (caps) {
    if (caps.imageOutput === true && !caps.reasoning && !caps.tools) return false;
    if (caps.audioOutput === true && !caps.tools && /(tts|realtime|s2s|audio)/i.test(id)) return false;
  }

  const modality = String(rawItem.architecture?.modality || '').toLowerCase();
  if (modality && modality.includes('->')) {
    const outMod = modality.split('->')[1] || '';
    if (!outMod.includes('text')) return false;
  }

  for (const rx of EXCLUDED_MODEL_PATTERNS) {
    if (rx.test(id)) return false;
  }

  return true;
}

function detectVisionCapability(rawItem, id) {
  const caps = rawItem.capabilities && typeof rawItem.capabilities === 'object' ? rawItem.capabilities : null;
  if (caps && typeof caps.vision === 'boolean') {
    return caps.vision;
  }

  const inputMods = rawItem.input_modalities || rawItem.modalities || rawItem.architecture?.input_modalities;
  if (Array.isArray(inputMods)) {
    return inputMods.some((m) => /image|vision|multimodal/i.test(String(m)));
  }

  const modality = String(rawItem.architecture?.modality || '').toLowerCase();
  if (modality && modality.includes('->')) {
    const inMod = modality.split('->')[0] || '';
    return inMod.includes('image');
  }

  return VISION_HINT_PATTERN.test(id);
}

function detectReasoningCapability(rawItem, id) {
  const caps = rawItem.capabilities && typeof rawItem.capabilities === 'object' ? rawItem.capabilities : null;
  if (caps && typeof caps.reasoning === 'boolean') {
    return caps.reasoning;
  }
  return REASONING_HINT_PATTERN.test(id);
}

function computeCandidateScore(model) {
  let score = 0;
  if (model.ownedBy === 'combo') score += 35;
  if (FAST_HINT_PATTERN.test(model.id)) score += 20;
  if (model.vision) score += 10;
  if (model.reasoning) score += 8;
  if (model.contextWindow >= 128000) score += 6;
  else if (model.contextWindow >= 32000) score += 3;
  if (!DATE_SUFFIX_RE.test(model.id)) score += 12;
  if (/(^|[-_/])(review|agentic|character)([-_/]|$)/i.test(model.id)) score -= 8;
  if (model.created && model.created > 1700000000) {
    score += Math.min((model.created - 1700000000) / 10000000, 15);
  }
  return score;
}

function formatModelLabel(model) {
  const parts = [model.id];
  if (model.vision) parts.push('[Vision]');
  if (typeof model.latencyMs === 'number' && model.latencyMs > 0) {
    parts.push('(' + model.latencyMs + 'ms)');
  }
  return parts.join(' ');
}

function extractRawModelList(payload) {
  if (!payload) return [];
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload.data)) return payload.data;
  if (Array.isArray(payload.models)) return payload.models;
  return [];
}

function filterAndNormalizeModels(rawList) {
  const seenLower = new Map();

  for (const item of rawList) {
    if (!item) continue;
    const rawObj = typeof item === 'string' ? { id: item } : item;
    const id = String(rawObj.id || rawObj.name || '').trim();
    if (!isSuitableChatModel(rawObj, id)) continue;

    const lowerKey = id.toLowerCase();
    if (seenLower.has(lowerKey)) {
      const existing = seenLower.get(lowerKey);
      if (id === lowerKey && existing.id !== lowerKey) {
        seenLower.set(lowerKey, { rawObj, id });
      }
      continue;
    }
    seenLower.set(lowerKey, { rawObj, id });
  }

  const allLowerIds = new Set(seenLower.keys());
  const normalized = [];

  for (const { rawObj, id } of seenLower.values()) {
    const baseWithoutDate = id.replace(DATE_SUFFIX_RE, '');
    if (baseWithoutDate !== id && allLowerIds.has(baseWithoutDate.toLowerCase())) {
      continue;
    }

    const vision = detectVisionCapability(rawObj, id);
    const reasoning = detectReasoningCapability(rawObj, id);
    const contextWindow = Number(
      rawObj.capabilities?.contextWindow ||
      rawObj.context_length ||
      rawObj.context_window ||
      0
    ) || 0;
    const created = Number(rawObj.created) || 0;
    const ownedBy = String(rawObj.owned_by || '').toLowerCase();

    const modelObj = {
      id,
      vision,
      reasoning,
      contextWindow,
      created,
      ownedBy
    };
    modelObj.score = computeCandidateScore(modelObj);
    normalized.push(modelObj);
  }

  normalized.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  return normalized.slice(0, PROBE_MAX_PER_PROVIDER);
}

// ===== LIVE FETCH + READINESS PROBE =====

async function fetchWithTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function runConcurrencyPool(tasks, concurrency) {
  const results = new Array(tasks.length);
  let cursor = 0;

  async function worker() {
    while (cursor < tasks.length) {
      const idx = cursor++;
      results[idx] = await tasks[idx]();
    }
  }

  const workerCount = Math.min(concurrency, tasks.length);
  await Promise.all(Array.from({ length: workerCount }, worker));
  return results;
}

async function probeModelReadiness(provider, model) {
  const startedAt = Date.now();
  try {
    const response = await fetchWithTimeout(
      provider.chatUrl,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + provider.apiKey
        },
        body: JSON.stringify({
          model: model.id,
          messages: [{ role: 'user', content: 'Hi' }],
          max_tokens: 16,
          stream: false
        })
      },
      PROBE_TIMEOUT_MS
    );

    const latencyMs = Date.now() - startedAt;
    if (!response.ok) {
      return { ok: false, status: response.status, latencyMs };
    }

    const data = await response.json().catch(() => null);
    const msg = data && Array.isArray(data.choices) && data.choices.length > 0 ? data.choices[0].message : null;
    const hasOutput = Boolean(
      msg && (
        (typeof msg.content === 'string' && msg.content.trim().length > 0) ||
        (typeof msg.reasoning_content === 'string' && msg.reasoning_content.trim().length > 0)
      )
    );
    return { ok: hasOutput, status: response.status, latencyMs };
  } catch {
    return { ok: false, status: 0, latencyMs: Date.now() - startedAt };
  }
}

async function fetchRawModelsForProvider(provider) {
  const startedAt = Date.now();
  let lastError = 'No models endpoint configured';

  for (const url of provider.modelsUrls) {
    try {
      const response = await fetchWithTimeout(
        url,
        {
          method: 'GET',
          headers: {
            'Authorization': 'Bearer ' + provider.apiKey,
            'Accept': 'application/json'
          }
        },
        FETCH_MODELS_TIMEOUT_MS
      );

      if (!response.ok) {
        const body = await response.text().catch(() => '');
        lastError = `HTTP ${response.status}${body ? ': ' + body.slice(0, 120) : ''}`;
        continue;
      }

      const payload = await response.json();
      const rawList = extractRawModelList(payload);
      const candidates = filterAndNormalizeModels(rawList);

      return {
        provider,
        status: 'ok',
        listLatencyMs: Date.now() - startedAt,
        totalRaw: rawList.length,
        candidates
      };
    } catch (err) {
      lastError = err.name === 'AbortError' ? `Timeout (${FETCH_MODELS_TIMEOUT_MS}ms)` : err.message;
    }
  }

  return {
    provider,
    status: 'error',
    error: lastError,
    listLatencyMs: Date.now() - startedAt,
    totalRaw: 0,
    candidates: []
  };
}

function shouldVerifyModels() {
  const envVal = String(process.env.VERIFY_MODELS || 'true').toLowerCase();
  return envVal !== 'false' && envVal !== '0';
}

async function discoverAndVerifyAll(providers) {
  // Step 1: Fetch /models from all configured providers in parallel
  const fetched = await Promise.all(providers.map((p) => fetchRawModelsForProvider(p)));
  const verifyEnabled = shouldVerifyModels();

  if (!verifyEnabled) {
    return fetched.map((entry) => {
      if (entry.status !== 'ok') {
        return {
          id: entry.provider.id,
          name: entry.provider.name,
          status: 'error',
          error: entry.error,
          latencyMs: entry.listLatencyMs,
          totalRaw: 0,
          count: 0,
          verified: false,
          models: []
        };
      }
      const models = entry.candidates.map((m) => ({
        id: m.id,
        label: formatModelLabel(m),
        vision: m.vision,
        reasoning: m.reasoning,
        contextWindow: m.contextWindow || undefined,
        verified: false
      }));
      return {
        id: entry.provider.id,
        name: entry.provider.name,
        status: 'ok',
        latencyMs: entry.listLatencyMs,
        totalRaw: entry.totalRaw,
        count: models.length,
        verified: false,
        models
      };
    });
  }

  // Step 2: Run parallel readiness probe across ALL candidates from ALL healthy providers
  const probeTasks = [];
  const taskMeta = [];

  for (const entry of fetched) {
    if (entry.status !== 'ok') continue;
    for (const model of entry.candidates) {
      taskMeta.push({ providerId: entry.provider.id, model });
      probeTasks.push(() => probeModelReadiness(entry.provider, model));
    }
  }

  const probeResults = await runConcurrencyPool(probeTasks, PROBE_CONCURRENCY);

  // Group verified models per provider
  const verifiedByProvider = new Map();
  const rateLimitedByProvider = new Map();

  for (let i = 0; i < probeResults.length; i++) {
    const res = probeResults[i];
    const { providerId, model } = taskMeta[i];
    if (res.ok) {
      if (!verifiedByProvider.has(providerId)) verifiedByProvider.set(providerId, []);
      verifiedByProvider.get(providerId).push({
        ...model,
        latencyMs: res.latencyMs,
        verified: true
      });
    } else if (res.status === 429) {
      rateLimitedByProvider.set(providerId, (rateLimitedByProvider.get(providerId) || 0) + 1);
    }
  }

  return fetched.map((entry) => {
    if (entry.status !== 'ok') {
      return {
        id: entry.provider.id,
        name: entry.provider.name,
        status: 'error',
        error: entry.error,
        latencyMs: entry.listLatencyMs,
        totalRaw: 0,
        count: 0,
        verified: false,
        models: []
      };
    }

    const ready = verifiedByProvider.get(entry.provider.id) || [];

    // Sort verified models fastest-first (with tiny bias against review/character variants)
    ready.sort((a, b) => {
      const aPenalty = /(^|[-_/])(review|character)([-_/]|$)/i.test(a.id) ? 600 : 0;
      const bPenalty = /(^|[-_/])(review|character)([-_/]|$)/i.test(b.id) ? 600 : 0;
      return (a.latencyMs + aPenalty) - (b.latencyMs + bPenalty);
    });

    // If every probe failed strictly due to 429 rate limits, keep top unverified candidates as graceful fallback
    let finalModels;
    let isVerified = true;
    if (ready.length > 0) {
      finalModels = ready.map((m) => ({
        id: m.id,
        label: formatModelLabel(m),
        vision: m.vision,
        reasoning: m.reasoning,
        latencyMs: m.latencyMs,
        contextWindow: m.contextWindow || undefined,
        verified: true
      }));
    } else if ((rateLimitedByProvider.get(entry.provider.id) || 0) > 0 && entry.candidates.length > 0) {
      isVerified = false;
      finalModels = entry.candidates.slice(0, 10).map((m) => ({
        id: m.id,
        label: formatModelLabel(m),
        vision: m.vision,
        reasoning: m.reasoning,
        contextWindow: m.contextWindow || undefined,
        verified: false
      }));
    } else {
      finalModels = [];
    }

    return {
      id: entry.provider.id,
      name: entry.provider.name,
      status: finalModels.length > 0 ? 'ok' : 'empty',
      latencyMs: entry.listLatencyMs,
      totalRaw: entry.totalRaw,
      totalCandidates: entry.candidates.length,
      count: finalModels.length,
      verified: isVerified,
      models: finalModels
    };
  });
}

function buildAutoCandidates(activeProviders) {
  // Rank all verified models across all healthy providers by speed & quality,
  // interleaving providers so Auto fails over smoothly across providers.
  const healthy = activeProviders.filter((p) => p.status === 'ok' && p.models.length > 0);

  function interleave(filterFn, maxTotal) {
    const queues = healthy.map((p) => ({
      provider: p.id,
      items: p.models.filter(filterFn)
    }))
      .filter((q) => q.items.length > 0)
      .sort((a, b) => (a.items[0].latencyMs || 99999) - (b.items[0].latencyMs || 99999));

    const result = [];
    let index = 0;
    while (result.length < maxTotal) {
      let addedInRound = false;
      for (const q of queues) {
        if (index < q.items.length && result.length < maxTotal) {
          const m = q.items[index];
          result.push({
            provider: q.provider,
            model: m.id,
            vision: m.vision,
            latencyMs: m.latencyMs
          });
          addedInRound = true;
        }
      }
      if (!addedInRound) break;
      index++;
    }
    return result;
  }

  const text = interleave((m) => !/(^|[-_/])(review|character)([-_/]|$)/i.test(m.id), 16);
  const textFallback = text.length > 0 ? text : interleave(() => true, 16);
  const vision = interleave((m) => m.vision === true, 12);

  return {
    text: textFallback,
    vision: vision.length > 0 ? vision : textFallback.slice(0, 8)
  };
}

// ===== PERSISTENT CACHE (MEMORY + DISK) =====

function getCacheTtlMs() {
  const parsed = Number(process.env.MODELS_CACHE_TTL_MS);
  return Number.isFinite(parsed) && parsed >= 60000 ? parsed : DEFAULT_CACHE_TTL_MS;
}

function getCacheFilePath() {
  if (process.env.VERCEL) {
    return '/tmp/spk-models-cache.json';
  }
  return path.join(__dirname, '..', '.cache', 'models-cache.json');
}

function getProvidersSignature(providers) {
  const verifyFlag = shouldVerifyModels() ? 'v2-verified' : 'v2-raw';
  return verifyFlag + '|' + providers.map((p) => `${p.id}:${p.baseUrl}`).join('|');
}

function readDiskCache() {
  try {
    const filePath = getCacheFilePath();
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.providers) || !parsed.fetchedAt) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeDiskCache(catalog) {
  try {
    const filePath = getCacheFilePath();
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(filePath, JSON.stringify(catalog, null, 2), 'utf8');
  } catch (err) {
    console.warn('[Models Cache] Disk save skipped:', err.message);
  }
}

function isCacheValid(cache, signature, ttlMs) {
  if (!cache || !cache.fetchedAt) return false;
  if (cache.signature !== signature) return false;
  if (!Array.isArray(cache.providers)) return false;
  const totalModels = cache.providers.reduce((sum, p) => sum + (p.models ? p.models.length : 0), 0);
  if (totalModels === 0) return false;
  return Date.now() - cache.fetchedAt < ttlMs;
}

async function getModelsCatalog({ forceRefresh = false } = {}) {
  const providers = getConfiguredProviders();
  const signature = getProvidersSignature(providers);
  const ttlMs = getCacheTtlMs();

  if (providers.length === 0) {
    return {
      fetchedAt: Date.now(),
      ttlMs,
      cached: false,
      totalModels: 0,
      providers: [],
      auto: { text: [], vision: [] },
      warning: 'Belum ada API key provider AI yang dikonfigurasi di environment (.env).'
    };
  }

  // 1. Check in-memory cache
  if (!forceRefresh && isCacheValid(memoryCache, signature, ttlMs)) {
    return { ...memoryCache, cached: true, cacheSource: 'memory' };
  }

  // 2. Check disk cache (persists across local server restarts / warm Vercel instances)
  if (!forceRefresh) {
    const diskCache = readDiskCache();
    if (isCacheValid(diskCache, signature, ttlMs)) {
      memoryCache = diskCache;
      return { ...diskCache, cached: true, cacheSource: 'disk' };
    }
  }

  // 3. Deduplicate concurrent live refreshes
  if (pendingFetch) {
    return pendingFetch;
  }

  pendingFetch = (async () => {
    try {
      const results = await discoverAndVerifyAll(providers);
      const totalModels = results.reduce((sum, p) => sum + p.models.length, 0);

      // If live fetch yielded 0 models across all providers, fall back to stale cache if available
      if (totalModels === 0) {
        const stale = memoryCache || readDiskCache();
        if (stale && stale.providers && stale.providers.some((p) => p.models && p.models.length > 0)) {
          return {
            ...stale,
            cached: true,
            stale: true,
            cacheSource: 'stale-fallback',
            providerErrors: results.filter((r) => r.status === 'error').map((r) => ({ id: r.id, error: r.error }))
          };
        }
      }

      const catalog = {
        fetchedAt: Date.now(),
        ttlMs,
        signature,
        totalModels,
        providers: results,
        auto: buildAutoCandidates(results)
      };

      if (totalModels > 0) {
        memoryCache = catalog;
        writeDiskCache(catalog);
      }

      return { ...catalog, cached: false, cacheSource: 'live' };
    } finally {
      pendingFetch = null;
    }
  })();

  return pendingFetch;
}

function getPublicCatalog(catalog) {
  const { signature, ...publicData } = catalog;
  return publicData;
}

module.exports = {
  getConfiguredProviders,
  getProviderById,
  getModelsCatalog,
  getPublicCatalog
};
