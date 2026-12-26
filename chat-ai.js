/**
 * SPK Calculator - AI Chat Core Logic
 * Shared across all method AI chat pages
 *
 * Zero hardcoded AI providers or models:
 * - Active providers and suitable chat/vision models are discovered dynamically
 *   from `/api/models`, persisted in localStorage for instant subsequent loads,
 *   and refreshed automatically when stale or on manual refresh.
 *
 * Each HTML page must define BEFORE including this file:
 * - METHOD_ID, METHOD_NAME, METHOD_FULL_NAME, SYSTEM_PROMPT
 */

// ===== API ENDPOINTS (keys & providers configured on server via .env) =====
var API_PROXY_URL = '/api/chat';
var MODELS_API_URL = '/api/models';

// ===== STORAGE KEYS =====
var STORAGE_KEY = 'spk_chat_' + (typeof METHOD_ID !== 'undefined' ? METHOD_ID : 'default');
var MODELS_CACHE_KEY = 'spk_ai_models_catalog_v1';
var SELECTED_MODEL_KEY = 'spk_ai_selected_model_v1';
var LAST_WORKING_MODEL_KEY = 'spk_ai_last_working_model_v1';
var CLIENT_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour client-side freshness window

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
  if (!file || !file.type || !file.type.startsWith('image/')) return;
  var reader = new FileReader();
  reader.onload = function (e) {
    uploadedImageData = e.target.result;
    document.getElementById('image-preview').src = e.target.result;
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

  // Restore saved/previous selection if still available; otherwise default to global auto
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

  // Render cached catalog immediately so UI is ready with zero wait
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

// ===== SELECTION PARSING & DYNAMIC AUTO CANDIDATES =====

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
  // Legacy fallback if any old value existed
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

    // Fallback: build directly from providers if catalog.auto is empty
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
        var nonVision = list.filter(function (m) { return !m.vision; });
        list = visionOnly.concat(nonVision);
      }
      candidates = list.slice(0, 14).map(function (m) {
        return { provider: targetProvider.id, model: m.id, vision: m.vision };
      });
    }
  }

  // Prioritize last known working model (if still in candidates) for instant success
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

// ===== UNIFIED API CALLER (WORKS WITH ANY CONFIGURED PROVIDER) =====

async function callProviderApi(providerId, modelId, question, image) {
  var userContent = image ? [
    { type: 'text', text: question || 'Jelaskan soal pada gambar ini dan berikan solusi langkah demi langkah.' },
    { type: 'image_url', image_url: { url: image } }
  ] : question;

  var messages = [
    { role: 'system', content: SYSTEM_PROMPT },
    ...chatHistory.slice(-6).map(function (h) { return { role: h.role, content: h.content }; }),
    { role: 'user', content: userContent }
  ];

  var response = await fetch(API_PROXY_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      provider: providerId,
      model: modelId,
      messages: messages,
      max_tokens: 4000,
      temperature: 0.7
    })
  });

  if (!response.ok) {
    var err = await response.json().catch(function () { return {}; });
    if (response.status === 404) {
      throw new Error('Server AI tidak berjalan. Jalankan "npm run dev" lalu buka http://localhost:3000, atau deploy ke Vercel.');
    }
    throw new Error(err.message || err.error?.message || err.error || providerId + ' API error (' + response.status + ')');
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
    console.log('[Auto] Trying: ' + targetKey);
    try {
      var resultText = await callProviderApi(target.provider, target.model, question, image);
      if (resultText && resultText.trim().length > 5) {
        saveLastWorkingModel(modeKey, target.provider, target.model);
        return { text: resultText, model: target.provider + ' / ' + target.model };
      }
      throw new Error('Respons kosong atau tidak valid');
    } catch (err) {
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

  // Hide welcome message on first chat
  var welcome = document.querySelector('.welcome-message');
  if (welcome) welcome.style.display = 'none';

  addMessage('user', message, image);
  messageInput.value = '';
  messageInput.style.height = 'auto';
  removeImage();

  var loadingId = addMessage('ai', 'loading');

  try {
    // Ensure catalog is loaded before dispatching if still initializing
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
    updateMessage(loadingId, 'Error: ' + error.message);
  }
}

// ===== MARKDOWN + MATH RENDERING =====

function formatResponse(text) {
  if (typeof marked !== 'undefined') {
    marked.setOptions({ breaks: true, gfm: true });

    // Protect math expressions from markdown parsing
    var mathBlocks = [];
    var protectedText = text;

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

    // Parse markdown
    var html = marked.parse(protectedText);

    // Replace math placeholders with KaTeX rendered HTML
    mathBlocks.forEach(function (block, idx) {
      var placeholder = 'MATHPLACEHOLDER' + idx + 'ENDMATH';
      var rendered = '';

      if (typeof katex !== 'undefined') {
        try {
          rendered = katex.renderToString(block.formula, {
            displayMode: block.display,
            throwOnError: false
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

  // Fallback without marked
  return text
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

    // Hide welcome message when restoring
    var welcome = document.querySelector('.welcome-message');
    if (welcome) welcome.style.display = 'none';

    // Restore messages to UI
    chatHistory = messages;
    messages.forEach(function (msg) {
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

// ===== UI HELPER FUNCTIONS =====

function addMessage(type, content, image) {
  var chatMessages = document.getElementById('chat-messages');
  var messageId = 'msg-' + Date.now() + '-' + Math.random().toString(36).substr(2, 5);
  var messageDiv = document.createElement('div');
  messageDiv.className = 'chat-message ' + (type === 'user' ? 'user-message' : 'ai-message');
  messageDiv.id = messageId;

  if (type === 'user') {
    messageDiv.innerHTML =
      '<div class="message-content">' +
      (image ? '<img src="' + image + '" class="message-image">' : '') +
      (content ? '<p>' + escapeHtml(content) + '</p>' : '') +
      '</div>';
  } else if (content === 'loading') {
    messageDiv.innerHTML =
      '<div class="message-content">' +
      '<div class="loading-dots"><span></span><span></span><span></span></div>' +
      '</div>';
  } else {
    messageDiv.innerHTML =
      '<div class="message-content">' +
      '<div class="ai-text markdown-body">' + formatResponse(content) + '</div>' +
      '</div>';
  }

  chatMessages.appendChild(messageDiv);
  chatMessages.scrollTop = chatMessages.scrollHeight;
  return messageId;
}

function updateMessage(messageId, content, model) {
  var messageDiv = document.getElementById(messageId);
  if (!messageDiv) return;

  messageDiv.innerHTML =
    '<div class="message-content">' +
    '<div class="ai-text markdown-body">' + formatResponse(content) + '</div>' +
    (model ? '<span class="model-tag">' + escapeHtml(model) + '</span>' : '') +
    '</div>';
}

function escapeHtml(text) {
  var div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// ===== DYNAMIC CUSTOM SELECT DROPDOWN + REFRESH BUTTON =====

var customSelectEl = null;
var customSelectValueSpan = null;
var customSelectOptionsPanel = null;
var refreshModelsBtn = null;

function initCustomSelectShell() {
  var nativeSelect = document.getElementById('ai-model-select');
  if (!nativeSelect || customSelectEl) return;

  nativeSelect.style.display = 'none';

  customSelectEl = document.createElement('div');
  customSelectEl.className = 'custom-select';

  var trigger = document.createElement('button');
  trigger.className = 'custom-select-trigger';
  trigger.type = 'button';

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

  trigger.appendChild(customSelectValueSpan);
  trigger.appendChild(arrowSvg);

  customSelectOptionsPanel = document.createElement('div');
  customSelectOptionsPanel.className = 'custom-select-options';

  customSelectEl.appendChild(trigger);
  customSelectEl.appendChild(customSelectOptionsPanel);

  // Refresh button next to model dropdown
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

  trigger.addEventListener('click', function (e) {
    e.preventDefault();
    e.stopPropagation();
    var isOpen = customSelectEl.classList.contains('open');

    var allSelects = document.querySelectorAll('.custom-select.open');
    for (var k = 0; k < allSelects.length; k++) {
      allSelects[k].classList.remove('open');
    }

    if (!isOpen) {
      customSelectEl.classList.add('open');
      var selectedOption = customSelectOptionsPanel.querySelector('.custom-select-option.selected');
      if (selectedOption) {
        selectedOption.scrollIntoView({ block: 'nearest' });
      }
    }
  });

  customSelectOptionsPanel.addEventListener('click', function (e) {
    var target = e.target;
    if (!target.classList.contains('custom-select-option')) return;

    var value = target.getAttribute('data-value');
    if (!value) return;

    nativeSelect.value = value;
    saveSelectedModel(value);
    customSelectValueSpan.textContent = target.textContent;

    var allOptions = customSelectOptionsPanel.querySelectorAll('.custom-select-option');
    for (var m = 0; m < allOptions.length; m++) {
      allOptions[m].classList.remove('selected');
    }
    target.classList.add('selected');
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
      trigger.focus();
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

  customSelectOptionsPanel.innerHTML = '';

  var children = nativeSelect.children;
  for (var i = 0; i < children.length; i++) {
    var child = children[i];
    if (child.tagName === 'OPTGROUP') {
      var groupLabel = document.createElement('div');
      groupLabel.className = 'custom-select-group-label';
      groupLabel.textContent = child.label;
      customSelectOptionsPanel.appendChild(groupLabel);

      var groupOptions = child.children;
      for (var j = 0; j < groupOptions.length; j++) {
        var opt = groupOptions[j];
        var optionDiv = document.createElement('div');
        optionDiv.className = 'custom-select-option';
        optionDiv.setAttribute('data-value', opt.value);
        optionDiv.textContent = opt.text;
        if (opt.value === nativeSelect.value) {
          optionDiv.classList.add('selected');
        }
        customSelectOptionsPanel.appendChild(optionDiv);
      }
    } else if (child.tagName === 'OPTION') {
      var topOptionDiv = document.createElement('div');
      topOptionDiv.className = 'custom-select-option';
      topOptionDiv.setAttribute('data-value', child.value);
      topOptionDiv.textContent = child.text;
      if (child.value === nativeSelect.value) {
        topOptionDiv.classList.add('selected');
      }
      customSelectOptionsPanel.appendChild(topOptionDiv);
    }
  }

  syncCustomSelectSelection();
}

function syncCustomSelectSelection() {
  var nativeSelect = document.getElementById('ai-model-select');
  if (!nativeSelect || !customSelectValueSpan || !customSelectOptionsPanel) return;

  var selectedOpt = nativeSelect.options[nativeSelect.selectedIndex];
  customSelectValueSpan.textContent = selectedOpt ? selectedOpt.text : 'Auto';

  var allOptions = customSelectOptionsPanel.querySelectorAll('.custom-select-option');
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
