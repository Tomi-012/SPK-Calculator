/**
 * SPK Calculator - Hardened AI Chat Core Logic
 * Shared across all method AI chat pages
 *
 * Architecture & Security:
 * - Zero hardcoded AI providers or models: active providers & verified chat/vision
 *   models are discovered live via `/api/models` and persisted in localStorage.
 * - System prompts are enforced exclusively on the server (api/_prompts.js);
 *   the client only sends `method` + sanitized user/assistant messages.
 * - Strict DOM allowlist sanitizer protects against Markdown/HTML XSS attacks
 *   (including indirect prompt injection payloads), with KaTeX `trust: false`.
 * - Smart Auto automatically selects verified Vision models when an image is sent.
 *
 * Each HTML page defines BEFORE including this file:
 * - METHOD_ID, METHOD_NAME, METHOD_FULL_NAME
 */

// ===== API ENDPOINTS (keys, providers, & system prompts secured on server) =====
var API_PROXY_URL = '/api/chat';
var MODELS_API_URL = '/api/models';

// ===== STORAGE KEYS =====
var STORAGE_KEY = 'spk_chat_' + (typeof METHOD_ID !== 'undefined' ? METHOD_ID : 'default');
var MODELS_CACHE_KEY = 'spk_ai_models_catalog_v2';
var SELECTED_MODEL_KEY = 'spk_ai_selected_model_v1';
var LAST_WORKING_MODEL_KEY = 'spk_ai_last_working_model_v1';
var CLIENT_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour client-side freshness window
var MAX_IMAGE_FILE_BYTES = 5 * 1024 * 1024; // 5MB raw file limit
var SAFE_IMAGE_DATA_URL_RE = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=\s]+$/;

// ===== STATE =====
var uploadedImageData = null;
var chatHistory = [];
var modelsCatalog = null;
var modelsReadyPromise = null;
var isRefreshingModels = false;
var globalFailedModels = new Set();
var modelCooldowns = new Map();

// ===== UI SETUP =====
var messageInput = document.getElementById('message-input');
messageInput.addEventListener('input', function () {
  this.style.height = 'auto';
  this.style.height = Math.min(this.scrollHeight, 120) + 'px';
});

// ===== EVENT HANDLERS =====

function handleKeyDown(event) {
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault();
    sendMessage();
  }
}

function processImageFile(file) {
  if (!file || !file.type || !/^image\/(png|jpeg|jpg|webp|gif)$/i.test(file.type)) {
    alert('Format gambar tidak didukung. Gunakan PNG, JPG, WEBP, atau GIF.');
    return;
  }
  if (file.size > MAX_IMAGE_FILE_BYTES) {
    alert('Ukuran gambar maksimal 5MB.');
    return;
  }
  var reader = new FileReader();
  reader.onload = function (e) {
    var result = e.target.result;
    if (typeof result !== 'string' || !SAFE_IMAGE_DATA_URL_RE.test(result)) {
      alert('File gambar tidak valid.');
      return;
    }
    uploadedImageData = result;
    document.getElementById('image-preview').src = result;
    document.getElementById('image-preview-container').style.display = 'flex';
  };
  reader.readAsDataURL(file);
}

function handleImageUpload(event) {
  var file = event.target.files && event.target.files[0];
  if (!file) return;
  processImageFile(file);
}

// Support pasting images from clipboard (Ctrl+V / Cmd+V / Screenshot)
document.addEventListener('paste', function (event) {
  var clipboardData = event.clipboardData || window.clipboardData;
  if (!clipboardData || !clipboardData.items) return;

  var items = clipboardData.items;
  for (var i = 0; i < items.length; i++) {
    if (items[i].type && items[i].type.indexOf('image') !== -1) {
      var file = items[i].getAsFile();
      if (file) {
        event.preventDefault();
        processImageFile(file);
        break;
      }
    }
  }
});

// Support drag and drop image into chat
['dragenter', 'dragover'].forEach(function (eventName) {
  document.addEventListener(eventName, function (e) {
    e.preventDefault();
    e.stopPropagation();
  });
});

document.addEventListener('drop', function (e) {
  e.preventDefault();
  e.stopPropagation();
  var dt = e.dataTransfer;
  if (!dt || !dt.files || dt.files.length === 0) return;
  for (var i = 0; i < dt.files.length; i++) {
    if (dt.files[i].type && dt.files[i].type.startsWith('image/')) {
      processImageFile(dt.files[i]);
      break;
    }
  }
});

function removeImage() {
  uploadedImageData = null;
  document.getElementById('image-preview-container').style.display = 'none';
  document.getElementById('image-input').value = '';
}

function sendQuickPrompt(text) {
  document.getElementById('message-input').value = text;
  sendMessage();
}

// ===== MODEL CATALOG STORAGE & DYNAMIC DISCOVERY =====

function readCachedCatalog() {
  try {
    var raw = localStorage.getItem(MODELS_CACHE_KEY);
    if (!raw) return null;
    var parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.providers) || !parsed.savedAt) return null;
    return parsed;
  } catch (e) {
    return null;
  }
}

function saveCachedCatalog(catalog) {
  try {
    var payload = {
      fetchedAt: catalog.fetchedAt || Date.now(),
      savedAt: Date.now(),
      totalModels: catalog.totalModels || 0,
      providers: catalog.providers || [],
      auto: catalog.auto || { text: [], vision: [] }
    };
    localStorage.setItem(MODELS_CACHE_KEY, JSON.stringify(payload));
  } catch (e) {
    console.warn('[Models] Failed to save catalog to localStorage:', e);
  }
}

function getSavedSelectedModel() {
  try {
    return localStorage.getItem(SELECTED_MODEL_KEY) || 'auto';
  } catch (e) {
    return 'auto';
  }
}

function saveSelectedModel(value) {
  try {
    if (value) localStorage.setItem(SELECTED_MODEL_KEY, value);
  } catch (e) {
    // ignore storage errors
  }
}

function getLastWorkingModel(mode) {
  try {
    var raw = localStorage.getItem(LAST_WORKING_MODEL_KEY);
    if (!raw) return null;
    var parsed = JSON.parse(raw);
    return parsed && parsed[mode] ? parsed[mode] : null;
  } catch (e) {
    return null;
  }
}

function saveLastWorkingModel(mode, provider, model) {
  try {
    var raw = localStorage.getItem(LAST_WORKING_MODEL_KEY);
    var parsed = raw ? JSON.parse(raw) : {};
    parsed[mode] = { provider: provider, model: model, at: Date.now() };
    localStorage.setItem(LAST_WORKING_MODEL_KEY, JSON.stringify(parsed));
  } catch (e) {
    // ignore storage errors
  }
}

function getHealthyProviders(catalog) {
  if (!catalog || !Array.isArray(catalog.providers)) return [];
  return catalog.providers.filter(function (p) {
    return p && p.status === 'ok' && Array.isArray(p.models) && p.models.length > 0;
  });
}

function populateModelSelector(catalog) {
  var nativeSelect = document.getElementById('ai-model-select');
  if (!nativeSelect) return;

  var previousValue = nativeSelect.value || getSavedSelectedModel() || 'auto';
  var healthyProviders = getHealthyProviders(catalog);
  var totalModels = healthyProviders.reduce(function (sum, p) { return sum + p.models.length; }, 0);

  nativeSelect.innerHTML = '';

  var globalAutoOpt = document.createElement('option');
  globalAutoOpt.value = 'auto';
  globalAutoOpt.textContent = totalModels > 0
    ? 'Auto (' + totalModels + ' model)'
    : 'Auto (Menunggu model...)';
  nativeSelect.appendChild(globalAutoOpt);

  for (var i = 0; i < healthyProviders.length; i++) {
    var provider = healthyProviders[i];
    var optgroup = document.createElement('optgroup');
    optgroup.label = provider.name + ' (' + provider.models.length + ')';

    var providerAutoOpt = document.createElement('option');
    providerAutoOpt.value = 'auto::' + provider.id;
    providerAutoOpt.textContent = 'Auto (' + provider.name + ')';
    optgroup.appendChild(providerAutoOpt);

    for (var j = 0; j < provider.models.length; j++) {
      var m = provider.models[j];
      var opt = document.createElement('option');
      opt.value = provider.id + '::' + m.id;
      opt.textContent = m.label || (m.vision ? m.id + ' [Vision]' : m.id);
      optgroup.appendChild(opt);
    }

    nativeSelect.appendChild(optgroup);
  }

  var savedTarget = getSavedSelectedModel();
  var candidateValue = previousValue && previousValue !== 'auto' ? previousValue : savedTarget;
  var hasCandidate = false;
  for (var k = 0; k < nativeSelect.options.length; k++) {
    if (nativeSelect.options[k].value === candidateValue) {
      hasCandidate = true;
      break;
    }
  }
  nativeSelect.value = hasCandidate ? candidateValue : 'auto';

  rebuildCustomSelect();
  updateRefreshButtonState(false, catalog);
}

async function fetchModelsFromServer(forceRefresh) {
  var url = forceRefresh ? MODELS_API_URL + '?refresh=1' : MODELS_API_URL;
  var response = await fetch(url, {
    method: 'GET',
    headers: { 'Accept': 'application/json' },
    cache: 'no-store'
  });

  if (!response.ok) {
    var errData = await response.json().catch(function () { return {}; });
    if (response.status === 404) {
      throw new Error('Server AI tidak berjalan. Jalankan "npm run dev" lalu buka http://localhost:3000, atau deploy ke Vercel.');
    }
    throw new Error(errData.error || 'Gagal memuat daftar model (' + response.status + ')');
  }

  var catalog = await response.json();
  if (!catalog || !Array.isArray(catalog.providers)) {
    throw new Error('Format daftar model tidak valid');
  }

  modelsCatalog = catalog;
  if (getHealthyProviders(catalog).length > 0) {
    saveCachedCatalog(catalog);
  }
  populateModelSelector(catalog);
  return catalog;
}

function initModelsCatalog(forceRefresh) {
  var cached = !forceRefresh ? readCachedCatalog() : null;

  if (cached && getHealthyProviders(cached).length > 0) {
    modelsCatalog = cached;
    populateModelSelector(cached);

    var age = Date.now() - (cached.savedAt || 0);
    if (age < CLIENT_CACHE_TTL_MS) {
      modelsReadyPromise = Promise.resolve(cached);
      return modelsReadyPromise;
    }
  }

  if (isRefreshingModels && modelsReadyPromise) {
    return modelsReadyPromise;
  }

  isRefreshingModels = true;
  updateRefreshButtonState(true, modelsCatalog);

  modelsReadyPromise = fetchModelsFromServer(Boolean(forceRefresh))
    .catch(function (err) {
      console.warn('[Models] Live discovery failed:', err.message);
      if (!modelsCatalog) {
        populateModelSelector({ providers: [], totalModels: 0 });
      }
      return modelsCatalog;
    })
    .finally(function () {
      isRefreshingModels = false;
      updateRefreshButtonState(false, modelsCatalog);
    });

  return modelsReadyPromise;
}

// ===== SELECTION PARSING & SMART AUTO (TEXT + VISION) =====

function parseModelSelection(value) {
  if (!value || value === 'auto' || value === 'all-auto') {
    return { mode: 'global-auto', provider: null, model: null };
  }
  if (value.indexOf('auto::') === 0) {
    return { mode: 'provider-auto', provider: value.slice(6), model: null };
  }
  var sepIdx = value.indexOf('::');
  if (sepIdx > 0) {
    return {
      mode: 'direct',
      provider: value.slice(0, sepIdx),
      model: value.slice(sepIdx + 2)
    };
  }
  return { mode: 'global-auto', provider: null, model: null };
}

function getAutoCandidates(providerFilter, hasImage) {
  var candidates = [];

  if (!modelsCatalog) return candidates;

  if (!providerFilter) {
    var autoList = hasImage
      ? (modelsCatalog.auto && modelsCatalog.auto.vision) || []
      : (modelsCatalog.auto && modelsCatalog.auto.text) || [];
    candidates = autoList.slice();

    if (candidates.length === 0) {
      var healthy = getHealthyProviders(modelsCatalog);
      for (var i = 0; i < healthy.length; i++) {
        var p = healthy[i];
        for (var j = 0; j < p.models.length; j++) {
          if (!hasImage || p.models[j].vision) {
            candidates.push({ provider: p.id, model: p.models[j].id, vision: p.models[j].vision });
          }
        }
      }
    }
  } else {
    var healthyProviders = getHealthyProviders(modelsCatalog);
    var targetProvider = null;
    for (var k = 0; k < healthyProviders.length; k++) {
      if (healthyProviders[k].id === providerFilter) {
        targetProvider = healthyProviders[k];
        break;
      }
    }
    if (targetProvider) {
      var list = targetProvider.models.slice();
      if (hasImage) {
        var visionOnly = list.filter(function (m) { return m.vision; });
        if (visionOnly.length > 0) {
          candidates = visionOnly.slice(0, 12).map(function (m) {
            return { provider: targetProvider.id, model: m.id, vision: true };
          });
        } else {
          // Selected provider has no vision models; smartly fall back to global verified vision models
          var globalVision = (modelsCatalog.auto && modelsCatalog.auto.vision) || [];
          candidates = globalVision.slice();
        }
      } else {
        candidates = list.slice(0, 14).map(function (m) {
          return { provider: targetProvider.id, model: m.id, vision: m.vision };
        });
      }
    }
  }

  // Prioritize last known working model for this mode (text or vision)
  var modeKey = (providerFilter || 'global') + ':' + (hasImage ? 'vision' : 'text');
  var lastWorking = getLastWorkingModel(modeKey);
  if (lastWorking && candidates.length > 1) {
    var idx = -1;
    for (var c = 0; c < candidates.length; c++) {
      if (candidates[c].provider === lastWorking.provider && candidates[c].model === lastWorking.model) {
        idx = c;
        break;
      }
    }
    if (idx > 0) {
      var hit = candidates.splice(idx, 1)[0];
      candidates.unshift(hit);
    }
  }

  return candidates;
}

// ===== UNIFIED HARDENED API CALLER =====

async function callProviderApi(providerId, modelId, question, image) {
  var userContent = image ? [
    { type: 'text', text: question || 'Jelaskan soal pada gambar ini dan berikan solusi langkah demi langkah.' },
    { type: 'image_url', image_url: { url: image } }
  ] : question;

  // Client ONLY sends user/assistant history; server enforces hardened SYSTEM_PROMPT for METHOD_ID
  var messages = chatHistory
    .slice(-6)
    .filter(function (h) { return h && (h.role === 'user' || h.role === 'assistant') && typeof h.content === 'string'; })
    .map(function (h) { return { role: h.role, content: h.content }; });
  messages.push({ role: 'user', content: userContent });

  var response = await fetch(API_PROXY_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      provider: providerId,
      model: modelId,
      method: typeof METHOD_ID !== 'undefined' ? METHOD_ID : 'saw',
      messages: messages,
      max_tokens: 4000,
      temperature: 0.7
    })
  });

  if (!response.ok) {
    var err = await response.json().catch(function () { return {}; });
    if (response.status === 404) {
      var notFoundErr = new Error(err.error || 'Server AI tidak berjalan. Jalankan "npm run dev" lalu buka http://localhost:3000, atau deploy ke Vercel.');
      if (!err.error) notFoundErr.nonRetryable = true;
      throw notFoundErr;
    }
    var msg = err.error || err.message || (providerId + ' API error (' + response.status + ')');
    var apiErr = new Error(msg);
    // Stop Auto retries immediately if blocked by security shield, bad input, or client rate limit
    if (response.status === 400 && /sistem keamanan|tidak valid|terlalu panjang|tidak diizinkan|format gambar/i.test(msg)) {
      apiErr.nonRetryable = true;
    }
    if (response.status === 403) {
      apiErr.nonRetryable = true;
    }
    if (response.status === 429 && /terlalu banyak permintaan|batas permintaan per jam/i.test(msg)) {
      apiErr.nonRetryable = true;
    }
    throw apiErr;
  }

  var data = await response.json();
  return data.choices?.[0]?.message?.content || '';
}

async function handleAutoMode(providerFilter, question, image) {
  var candidates = getAutoCandidates(providerFilter, Boolean(image));
  if (candidates.length === 0) {
    throw new Error('Belum ada model AI aktif. Pastikan API key provider sudah dikonfigurasi di .env lalu klik tombol Refresh Model.');
  }

  var now = Date.now();
  var validCandidates = candidates.filter(function (c) {
    var key = c.provider + '::' + c.model;
    if (globalFailedModels.has(key)) {
      var cooldownStart = modelCooldowns.get(key) || 0;
      if (now - cooldownStart < 60000) return false;
      globalFailedModels.delete(key);
      modelCooldowns.delete(key);
    }
    return true;
  });

  if (validCandidates.length === 0) {
    validCandidates = candidates.slice();
  }

  var modeKey = (providerFilter || 'global') + ':' + (image ? 'vision' : 'text');
  var lastError = null;

  for (var i = 0; i < validCandidates.length; i++) {
    var target = validCandidates[i];
    var targetKey = target.provider + '::' + target.model;
    console.log('[Auto' + (image ? ' Vision' : '') + '] Trying: ' + targetKey);
    try {
      var resultText = await callProviderApi(target.provider, target.model, question, image);
      if (resultText && resultText.trim().length > 5) {
        saveLastWorkingModel(modeKey, target.provider, target.model);
        return { text: resultText, model: target.provider + ' / ' + target.model };
      }
      throw new Error('Respons kosong atau tidak valid');
    } catch (err) {
      if (err && err.nonRetryable) {
        throw err;
      }
      console.warn('[Auto] ' + targetKey + ' failed: ' + err.message);
      globalFailedModels.add(targetKey);
      modelCooldowns.set(targetKey, Date.now());
      lastError = err;
      await new Promise(function (resolve) { setTimeout(resolve, 200); });
    }
  }

  throw new Error('Semua model pada mode Auto gagal: ' + (lastError ? lastError.message : 'Tidak ada respon'));
}

// ===== SEND MESSAGE =====

async function sendMessage() {
  var message = messageInput.value.trim();
  var image = uploadedImageData;
  if (!message && !image) return;

  var welcome = document.querySelector('.welcome-message');
  if (welcome) welcome.style.display = 'none';

  addMessage('user', message, image);
  messageInput.value = '';
  messageInput.style.height = 'auto';
  removeImage();

  var loadingId = addMessage('ai', 'loading');

  try {
    if (!modelsCatalog && modelsReadyPromise) {
      await modelsReadyPromise;
    }

    var selectedValue = document.getElementById('ai-model-select').value;
    var parsed = parseModelSelection(selectedValue);
    var res;

    if (parsed.mode === 'global-auto') {
      res = await handleAutoMode(null, message, image);
    } else if (parsed.mode === 'provider-auto') {
      res = await handleAutoMode(parsed.provider, message, image);
    } else {
      var text = await callProviderApi(parsed.provider, parsed.model, message, image);
      if (!text || !text.trim()) {
        throw new Error('Tidak ada respons dari model ' + parsed.model);
      }
      res = { text: text, model: parsed.provider + ' / ' + parsed.model };
    }

    updateMessage(loadingId, res.text, res.model);
    chatHistory.push({ role: 'user', content: message || '[Gambar]' });
    chatHistory.push({ role: 'assistant', content: res.text });
    saveChatToStorage();

  } catch (error) {
    console.error('AI Chat Error:', error);
    updateMessage(loadingId, error.message || 'Terjadi kesalahan saat memproses pesan.');
  }
}

// ===== STRICT ALLOWLIST HTML SANITIZER (XSS DEFENSE) =====

var ALLOWED_HTML_TAGS = {
  P: true, BR: true, STRONG: true, B: true, EM: true, I: true, U: true,
  S: true, DEL: true, CODE: true, PRE: true,
  H1: true, H2: true, H3: true, H4: true, H5: true, H6: true,
  UL: true, OL: true, LI: true, BLOCKQUOTE: true, HR: true,
  TABLE: true, THEAD: true, TBODY: true, TR: true, TH: true, TD: true,
  A: true, SPAN: true, DIV: true, SUP: true, SUB: true
};

function sanitizeMarkdownHtml(unsafeHtml) {
  var parser = new DOMParser();
  var doc = parser.parseFromString(unsafeHtml, 'text/html');

  function cleanNode(node) {
    if (node.nodeType === 3) {
      return document.createTextNode(node.nodeValue || '');
    }
    if (node.nodeType !== 1) {
      return document.createTextNode('');
    }

    var tag = node.tagName.toUpperCase();
    // Completely drop dangerous elements AND their inner content
    if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'IFRAME' || tag === 'OBJECT' ||
        tag === 'EMBED' || tag === 'SVG' || tag === 'MATH' || tag === 'TEMPLATE' ||
        tag === 'FORM' || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'BUTTON' ||
        tag === 'IMG' || tag === 'VIDEO' || tag === 'AUDIO' || tag === 'LINK' || tag === 'META') {
      return document.createTextNode('');
    }

    if (!ALLOWED_HTML_TAGS[tag]) {
      var frag = document.createDocumentFragment();
      for (var c = 0; c < node.childNodes.length; c++) {
        frag.appendChild(cleanNode(node.childNodes[c]));
      }
      return frag;
    }

    var safeEl = document.createElement(tag.toLowerCase());

    // Copy only safe allowlisted attributes
    if (tag === 'A') {
      var href = (node.getAttribute('href') || '').trim();
      if (/^https?:\/\//i.test(href)) {
        safeEl.setAttribute('href', href);
        safeEl.setAttribute('target', '_blank');
        safeEl.setAttribute('rel', 'noopener noreferrer');
      }
    } else if (tag === 'TH' || tag === 'TD') {
      var align = (node.getAttribute('align') || '').toLowerCase();
      if (align === 'left' || align === 'center' || align === 'right') {
        safeEl.setAttribute('align', align);
      }
      var colspan = node.getAttribute('colspan');
      if (colspan && /^\d{1,2}$/.test(colspan)) safeEl.setAttribute('colspan', colspan);
      var rowspan = node.getAttribute('rowspan');
      if (rowspan && /^\d{1,2}$/.test(rowspan)) safeEl.setAttribute('rowspan', rowspan);
    }

    for (var i = 0; i < node.childNodes.length; i++) {
      safeEl.appendChild(cleanNode(node.childNodes[i]));
    }
    return safeEl;
  }

  var container = document.createElement('div');
  var children = doc.body.childNodes;
  for (var k = 0; k < children.length; k++) {
    container.appendChild(cleanNode(children[k]));
  }
  return container.innerHTML;
}

// ===== MARKDOWN + SAFE MATH RENDERING =====

function formatResponse(text) {
  var safeInput = typeof text === 'string' ? text : '';

  if (typeof marked !== 'undefined') {
    var mathBlocks = [];
    var protectedText = safeInput;

    // Extract display math ($$...$$) first
    protectedText = protectedText.replace(/\$\$([\s\S]*?)\$\$/g, function (match, formula) {
      var idx = mathBlocks.length;
      mathBlocks.push({ display: true, formula: formula.trim() });
      return 'MATHPLACEHOLDER' + idx + 'ENDMATH';
    });

    // Extract inline math ($...$) — not across newlines
    protectedText = protectedText.replace(/\$([^\$\n]+?)\$/g, function (match, formula) {
      var idx = mathBlocks.length;
      mathBlocks.push({ display: false, formula: formula.trim() });
      return 'MATHPLACEHOLDER' + idx + 'ENDMATH';
    });

    // Parse markdown with Marked v18 stateless options, then strictly sanitize HTML BEFORE injecting trusted KaTeX markup
    var rawHtml = marked.parse(protectedText, { breaks: true, gfm: true });
    var html = sanitizeMarkdownHtml(rawHtml);

    mathBlocks.forEach(function (block, idx) {
      var placeholder = 'MATHPLACEHOLDER' + idx + 'ENDMATH';
      var rendered = '';

      if (typeof katex !== 'undefined') {
        try {
          rendered = katex.renderToString(block.formula, {
            displayMode: block.display,
            throwOnError: false,
            trust: false,
            maxExpand: 200
          });
        } catch (e) {
          rendered = '<code>' + escapeHtml(block.formula) + '</code>';
        }
      } else {
        rendered = '<code>' + escapeHtml(block.formula) + '</code>';
      }

      html = html.replace(placeholder, rendered);
    });

    return html;
  }

  // Fallback without marked (always escape HTML first)
  return escapeHtml(safeInput)
    .replace(/\n/g, '<br>')
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.*?)\*/g, '<em>$1</em>')
    .replace(/`(.*?)`/g, '<code>$1</code>');
}

// ===== LOCAL STORAGE (CHAT HISTORY) =====

function saveChatToStorage() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      messages: chatHistory,
      timestamp: Date.now()
    }));
  } catch (e) {
    console.warn('LocalStorage save failed:', e);
  }
}

function loadChatFromStorage() {
  try {
    var saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return;

    var data = JSON.parse(saved);
    var messages = data.messages || [];
    if (messages.length === 0) return;

    var welcome = document.querySelector('.welcome-message');
    if (welcome) welcome.style.display = 'none';

    chatHistory = messages.filter(function (m) {
      return m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string';
    });
    chatHistory.forEach(function (msg) {
      if (msg.role === 'user') {
        addMessage('user', msg.content, null);
      } else if (msg.role === 'assistant') {
        addMessage('ai', msg.content);
      }
    });
  } catch (e) {
    console.warn('LocalStorage load failed:', e);
  }
}

function clearChatHistory() {
  chatHistory = [];
  localStorage.removeItem(STORAGE_KEY);
  location.reload();
}

// ===== SAFE DOM UI HELPER FUNCTIONS =====

function addMessage(type, content, image) {
  var chatMessages = document.getElementById('chat-messages');
  var messageId = 'msg-' + Date.now() + '-' + Math.random().toString(36).substr(2, 5);
  var messageDiv = document.createElement('div');
  messageDiv.className = 'chat-message ' + (type === 'user' ? 'user-message' : 'ai-message');
  messageDiv.id = messageId;

  var contentDiv = document.createElement('div');
  contentDiv.className = 'message-content';

  if (type === 'user') {
    if (image && typeof image === 'string' && SAFE_IMAGE_DATA_URL_RE.test(image)) {
      var imgEl = document.createElement('img');
      imgEl.className = 'message-image';
      imgEl.alt = 'Lampiran soal';
      imgEl.src = image;
      contentDiv.appendChild(imgEl);
    }
    if (content) {
      var pEl = document.createElement('p');
      pEl.textContent = content;
      contentDiv.appendChild(pEl);
    }
  } else if (content === 'loading') {
    var dotsDiv = document.createElement('div');
    dotsDiv.className = 'loading-dots';
    dotsDiv.innerHTML = '<span></span><span></span><span></span>';
    contentDiv.appendChild(dotsDiv);
  } else {
    var aiTextDiv = document.createElement('div');
    aiTextDiv.className = 'ai-text markdown-body';
    aiTextDiv.innerHTML = formatResponse(content);
    contentDiv.appendChild(aiTextDiv);
  }

  messageDiv.appendChild(contentDiv);
  chatMessages.appendChild(messageDiv);
  chatMessages.scrollTop = chatMessages.scrollHeight;
  return messageId;
}

function updateMessage(messageId, content, model) {
  var messageDiv = document.getElementById(messageId);
  if (!messageDiv) return;

  messageDiv.textContent = '';
  var contentDiv = document.createElement('div');
  contentDiv.className = 'message-content';

  var aiTextDiv = document.createElement('div');
  aiTextDiv.className = 'ai-text markdown-body';
  aiTextDiv.innerHTML = formatResponse(content);
  contentDiv.appendChild(aiTextDiv);

  if (model) {
    var tagSpan = document.createElement('span');
    tagSpan.className = 'model-tag';
    tagSpan.textContent = model;
    contentDiv.appendChild(tagSpan);
  }

  messageDiv.appendChild(contentDiv);
}

function escapeHtml(text) {
  var div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// ===== DYNAMIC CUSTOM SELECT DROPDOWN + SEARCH + REFRESH BUTTON =====

var customSelectEl = null;
var customSelectTrigger = null;
var customSelectValueSpan = null;
var customSelectOptionsPanel = null;
var customSelectSearchInput = null;
var customSelectListEl = null;
var refreshModelsBtn = null;

function parseOptionDisplay(rawText) {
  var text = String(rawText || '');
  var latency = '';
  var vision = false;

  var latMatch = text.match(/\s*\((\d+\s*ms)\)\s*$/i);
  if (latMatch) {
    latency = latMatch[1].replace(/\s+/g, '');
    text = text.slice(0, latMatch.index);
  }

  if (/\s*\[Vision\]\s*/i.test(text)) {
    vision = true;
    text = text.replace(/\s*\[Vision\]\s*/i, ' ').trim();
  }

  return { name: text.trim(), vision: vision, latency: latency };
}

function createOptionElement(opt, selectedValue) {
  var optionDiv = document.createElement('div');
  optionDiv.className = 'custom-select-option';
  optionDiv.setAttribute('data-value', opt.value);
  optionDiv.setAttribute('data-search', (opt.text + ' ' + opt.value).toLowerCase());
  optionDiv.title = opt.text;

  if (opt.value === selectedValue) {
    optionDiv.classList.add('selected');
  }

  var parsed = parseOptionDisplay(opt.text);

  var mainSpan = document.createElement('span');
  mainSpan.className = 'option-main';

  var checkSpan = document.createElement('span');
  checkSpan.className = 'option-check';
  checkSpan.textContent = '✓';

  var nameSpan = document.createElement('span');
  nameSpan.className = 'option-name';
  nameSpan.textContent = parsed.name;

  mainSpan.appendChild(checkSpan);
  mainSpan.appendChild(nameSpan);
  optionDiv.appendChild(mainSpan);

  if (parsed.vision || parsed.latency) {
    var metaSpan = document.createElement('span');
    metaSpan.className = 'option-meta';

    if (parsed.vision) {
      var vBadge = document.createElement('span');
      vBadge.className = 'option-badge-vision';
      vBadge.textContent = 'Vision';
      metaSpan.appendChild(vBadge);
    }
    if (parsed.latency) {
      var lBadge = document.createElement('span');
      lBadge.className = 'option-badge-latency';
      lBadge.textContent = parsed.latency;
      metaSpan.appendChild(lBadge);
    }

    optionDiv.appendChild(metaSpan);
  }

  return optionDiv;
}

function filterDropdownOptions(query) {
  if (!customSelectListEl) return;
  var q = String(query || '').trim().toLowerCase();
  var groups = customSelectListEl.querySelectorAll('.custom-select-group');
  var topOptions = customSelectListEl.querySelectorAll(':scope > .custom-select-option');
  var visibleCount = 0;

  for (var t = 0; t < topOptions.length; t++) {
    var matchTop = !q || (topOptions[t].getAttribute('data-search') || '').indexOf(q) !== -1;
    topOptions[t].style.display = matchTop ? '' : 'none';
    if (matchTop) visibleCount++;
  }

  for (var g = 0; g < groups.length; g++) {
    var groupEl = groups[g];
    var groupSearch = (groupEl.getAttribute('data-group-search') || '').toLowerCase();
    var groupMatches = q && groupSearch.indexOf(q) !== -1;
    var opts = groupEl.querySelectorAll('.custom-select-option');
    var groupVisible = 0;

    for (var i = 0; i < opts.length; i++) {
      var optSearch = opts[i].getAttribute('data-search') || '';
      var show = !q || groupMatches || optSearch.indexOf(q) !== -1;
      opts[i].style.display = show ? '' : 'none';
      if (show) {
        groupVisible++;
        visibleCount++;
      }
    }
    groupEl.style.display = groupVisible > 0 ? '' : 'none';
  }

  var emptyEl = customSelectListEl.querySelector('.custom-select-empty');
  if (emptyEl) {
    emptyEl.style.display = visibleCount === 0 ? 'block' : 'none';
  }
}

function initCustomSelectShell() {
  var nativeSelect = document.getElementById('ai-model-select');
  if (!nativeSelect || customSelectEl) return;

  nativeSelect.style.display = 'none';

  customSelectEl = document.createElement('div');
  customSelectEl.className = 'custom-select';

  customSelectTrigger = document.createElement('button');
  customSelectTrigger.className = 'custom-select-trigger';
  customSelectTrigger.type = 'button';

  customSelectValueSpan = document.createElement('span');
  customSelectValueSpan.className = 'custom-select-value';
  customSelectValueSpan.textContent = nativeSelect.options[nativeSelect.selectedIndex]
    ? nativeSelect.options[nativeSelect.selectedIndex].text
    : 'Auto';

  var arrowSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  arrowSvg.setAttribute('class', 'custom-select-arrow');
  arrowSvg.setAttribute('width', '12');
  arrowSvg.setAttribute('height', '12');
  arrowSvg.setAttribute('viewBox', '0 0 24 24');
  arrowSvg.setAttribute('fill', 'none');
  var polyline = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
  polyline.setAttribute('points', '6 9 12 15 18 9');
  polyline.setAttribute('stroke', 'currentColor');
  polyline.setAttribute('stroke-width', '2');
  polyline.setAttribute('stroke-linecap', 'round');
  polyline.setAttribute('stroke-linejoin', 'round');
  arrowSvg.appendChild(polyline);

  customSelectTrigger.appendChild(customSelectValueSpan);
  customSelectTrigger.appendChild(arrowSvg);

  customSelectOptionsPanel = document.createElement('div');
  customSelectOptionsPanel.className = 'custom-select-options';

  var searchWrap = document.createElement('div');
  searchWrap.className = 'custom-select-search-wrap';

  customSelectSearchInput = document.createElement('input');
  customSelectSearchInput.type = 'text';
  customSelectSearchInput.className = 'custom-select-search';
  customSelectSearchInput.placeholder = 'Cari model atau ketik "vision"...';
  customSelectSearchInput.setAttribute('aria-label', 'Cari model AI');
  customSelectSearchInput.addEventListener('click', function (e) {
    e.stopPropagation();
  });
  customSelectSearchInput.addEventListener('input', function () {
    filterDropdownOptions(this.value);
  });
  searchWrap.appendChild(customSelectSearchInput);

  customSelectListEl = document.createElement('div');
  customSelectListEl.className = 'custom-select-list';

  customSelectOptionsPanel.appendChild(searchWrap);
  customSelectOptionsPanel.appendChild(customSelectListEl);

  customSelectEl.appendChild(customSelectTrigger);
  customSelectEl.appendChild(customSelectOptionsPanel);

  refreshModelsBtn = document.createElement('button');
  refreshModelsBtn.type = 'button';
  refreshModelsBtn.className = 'model-refresh-btn';
  refreshModelsBtn.title = 'Sinkronkan ulang daftar model AI dari provider aktif';
  refreshModelsBtn.setAttribute('aria-label', 'Refresh daftar model AI');
  refreshModelsBtn.innerHTML =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
    '<polyline points="23 4 23 10 17 10"></polyline>' +
    '<polyline points="1 20 1 14 7 14"></polyline>' +
    '<path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"></path>' +
    '</svg>';

  refreshModelsBtn.addEventListener('click', function (e) {
    e.preventDefault();
    e.stopPropagation();
    globalFailedModels.clear();
    modelCooldowns.clear();
    initModelsCatalog(true);
  });

  nativeSelect.parentNode.appendChild(customSelectEl);
  nativeSelect.parentNode.appendChild(refreshModelsBtn);

  customSelectTrigger.addEventListener('click', function (e) {
    e.preventDefault();
    e.stopPropagation();
    var isOpen = customSelectEl.classList.contains('open');

    var allSelects = document.querySelectorAll('.custom-select.open');
    for (var k = 0; k < allSelects.length; k++) {
      allSelects[k].classList.remove('open');
    }

    if (!isOpen) {
      customSelectEl.classList.add('open');
      if (customSelectSearchInput) {
        customSelectSearchInput.value = '';
        filterDropdownOptions('');
      }
      var selectedOption = customSelectListEl.querySelector('.custom-select-option.selected');
      if (selectedOption) {
        selectedOption.scrollIntoView({ block: 'nearest' });
      }
    }
  });

  customSelectListEl.addEventListener('click', function (e) {
    var target = e.target.closest('.custom-select-option');
    if (!target) return;

    var value = target.getAttribute('data-value');
    if (!value) return;

    nativeSelect.value = value;
    saveSelectedModel(value);
    syncCustomSelectSelection();
    customSelectEl.classList.remove('open');
  });

  document.addEventListener('click', function (e) {
    if (customSelectEl && !customSelectEl.contains(e.target)) {
      customSelectEl.classList.remove('open');
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && customSelectEl && customSelectEl.classList.contains('open')) {
      customSelectEl.classList.remove('open');
      customSelectTrigger.focus();
    }
  });

  nativeSelect.addEventListener('change', function () {
    saveSelectedModel(nativeSelect.value);
    syncCustomSelectSelection();
  });
}

function rebuildCustomSelect() {
  var nativeSelect = document.getElementById('ai-model-select');
  if (!nativeSelect) return;
  if (!customSelectEl) initCustomSelectShell();

  customSelectListEl.innerHTML = '';

  var children = nativeSelect.children;
  for (var i = 0; i < children.length; i++) {
    var child = children[i];
    if (child.tagName === 'OPTGROUP') {
      var groupWrap = document.createElement('div');
      groupWrap.className = 'custom-select-group';
      groupWrap.setAttribute('data-group-search', child.label);

      var groupLabel = document.createElement('div');
      groupLabel.className = 'custom-select-group-label';
      groupLabel.textContent = child.label;
      groupWrap.appendChild(groupLabel);

      var groupOptions = child.children;
      for (var j = 0; j < groupOptions.length; j++) {
        groupWrap.appendChild(createOptionElement(groupOptions[j], nativeSelect.value));
      }
      customSelectListEl.appendChild(groupWrap);
    } else if (child.tagName === 'OPTION') {
      customSelectListEl.appendChild(createOptionElement(child, nativeSelect.value));
    }
  }

  var emptyDiv = document.createElement('div');
  emptyDiv.className = 'custom-select-empty';
  emptyDiv.textContent = 'Model tidak ditemukan';
  emptyDiv.style.display = 'none';
  customSelectListEl.appendChild(emptyDiv);

  if (customSelectSearchInput && customSelectSearchInput.value) {
    filterDropdownOptions(customSelectSearchInput.value);
  }
  syncCustomSelectSelection();
}

function syncCustomSelectSelection() {
  var nativeSelect = document.getElementById('ai-model-select');
  if (!nativeSelect || !customSelectValueSpan || !customSelectListEl) return;

  var selectedOpt = nativeSelect.options[nativeSelect.selectedIndex];
  var labelText = selectedOpt ? selectedOpt.text : 'Auto';
  var parsed = parseOptionDisplay(labelText);
  customSelectValueSpan.textContent = parsed.vision ? parsed.name + ' [Vision]' : parsed.name;
  if (customSelectTrigger) {
    customSelectTrigger.title = labelText;
  }

  var allOptions = customSelectListEl.querySelectorAll('.custom-select-option');
  for (var n = 0; n < allOptions.length; n++) {
    allOptions[n].classList.remove('selected');
    if (allOptions[n].getAttribute('data-value') === nativeSelect.value) {
      allOptions[n].classList.add('selected');
    }
  }
}

function updateRefreshButtonState(loading, catalog) {
  if (!refreshModelsBtn) return;
  if (loading) {
    refreshModelsBtn.classList.add('loading');
    refreshModelsBtn.disabled = true;
    refreshModelsBtn.title = 'Menarik daftar model terbaru...';
  } else {
    refreshModelsBtn.classList.remove('loading');
    refreshModelsBtn.disabled = false;
    var count = catalog ? getHealthyProviders(catalog).reduce(function (s, p) { return s + p.models.length; }, 0) : 0;
    refreshModelsBtn.title = count > 0
      ? 'Sinkronkan ulang model AI (tersimpan: ' + count + ' model)'
      : 'Coba muat ulang daftar model AI';
  }
}

// ===== INIT =====
initCustomSelectShell();
rebuildCustomSelect();
initModelsCatalog(false);
loadChatFromStorage();
messageInput.focus();
