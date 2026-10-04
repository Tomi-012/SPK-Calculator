/**
 * SPK Calculator - AI Chat Core Logic
 * Shared across all method AI chat pages
 * 
 * Each HTML page must define BEFORE including this file:
 * - METHOD_ID, METHOD_NAME, METHOD_FULL_NAME, SYSTEM_PROMPT
 */

// ===== API PROXY (keys secured on server via .env) =====
var API_PROXY_URL = '/api/chat';

// ===== STATE =====
var uploadedImageData = null;
var chatHistory = [];
var STORAGE_KEY = 'spk_chat_' + (typeof METHOD_ID !== 'undefined' ? METHOD_ID : 'default');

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

// ===== STATE GLOBAL TRACKER FOR AUTO MODE =====
var globalFailedModels = new Set();
var modelCooldowns = new Map();

var GLM_AUTO_MODELS = [
  "glm-5.2", "glm-5.1", "glm-5", "glm-5-turbo",
  "glm-4.7", "glm-4.7-flash", "glm-4.6", "glm-4.6v",
  "glm-4.6v-flash", "glm-4.5", "glm-4.5-flash", "glm-4.5-air"
];

var QWEN_AUTO_MODELS = [
  "qwen3.5-omni-flash",
  "qwen3.5-omni-plus",
  "qwen3.8-omni-flash",
  "qwen-flash-character",
  "qwen-plus-character"
];

var ROUTER_AUTO_MODELS = [
  "alibaba/deepseek-v4.1-flash",
  "alibaba/qwen-coder-plus",
  "ag/gemini-3.5-flash-low",
  "ag/gemini-3-flash-agent",
  "alibaba/qwen3.8-flash",
  "Gacor",
  "kr/claude-haiku-4.5",
  "alibaba/kimi-k3"
];

// Top fastest models across all providers
var GLOBAL_AUTO_TEXT_MODELS = [
  { provider: '9router', model: 'alibaba/qwen-coder-plus' },
  { provider: '9router', model: 'alibaba/deepseek-v4.1-flash' },
  { provider: 'qwen', model: 'qwen-flash-character' },
  { provider: '9router', model: 'openrouter/nvidia/nemotron-3-super-120b-a12b:free' },
  { provider: 'glm', model: 'glm-4.5-air' },
  { provider: '9router', model: 'Gacor' },
  { provider: 'glm', model: 'glm-5.2' },
  { provider: '9router', model: 'alibaba/kimi-k3' }
];

var GLOBAL_AUTO_VISION_MODELS = [
  { provider: 'qwen', model: 'qwen3.5-omni-flash' },
  { provider: '9router', model: 'ag/gemini-3.5-flash-low' },
  { provider: '9router', model: 'ag/gemini-3-flash-agent' },
  { provider: '9router', model: 'alibaba/deepseek-v4.1-flash' },
  { provider: '9router', model: 'glm/glm-4.6v' },
  { provider: '9router', model: 'Gacor' },
  { provider: 'glm', model: 'glm-4.6v' }
];

// ===== GLOBAL AUTO MODE =====

async function handleGlobalAuto(question, image) {
  var candidates = image ? GLOBAL_AUTO_VISION_MODELS.slice() : GLOBAL_AUTO_TEXT_MODELS.slice();
  var now = Date.now();
  var validCandidates = candidates.filter(function(c) {
    var key = c.provider + ':' + c.model;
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

  var lastError = null;
  for (var i = 0; i < validCandidates.length; i++) {
    var target = validCandidates[i];
    var targetKey = target.provider + ':' + target.model;
    console.log("[Global Auto] Trying: " + targetKey);
    try {
      var resultText = null;
      if (target.provider === 'glm') {
        resultText = await callGLMApiDirect(target.model, question, image);
      } else if (target.provider === 'qwen') {
        resultText = await callQwenApiDirect(target.model, question, image);
      } else if (target.provider === '9router') {
        resultText = await callRouterApiDirect(target.model, question, image);
      }
      if (resultText && resultText.length > 5) {
        return { text: resultText, model: target.model };
      }
      throw new Error("Respons kosong atau tidak valid");
    } catch (err) {
      console.warn("[Global Auto] " + targetKey + " failed: " + err.message);
      globalFailedModels.add(targetKey);
      modelCooldowns.set(targetKey, Date.now());
      lastError = err;
      await new Promise(function(resolve) { setTimeout(resolve, 200); });
    }
  }

  throw new Error("Semua model pada Auto gagal: " + (lastError ? lastError.message : "Tidak ada respon"));
}

// ===== PROVIDER DETECTION =====

function detectProvider(model) {
  if (model === 'auto' || model === 'all-auto') return 'auto';
  var m = model.toLowerCase();
  if (m.startsWith('glm-') || (m.startsWith('glm') && !m.includes('/'))) return 'glm';
  if (m.startsWith('qwen') && !m.includes('/')) return 'qwen';
  if (m === 'router-auto') return '9router';
  return '9router';
}

// ===== SEND MESSAGE =====

async function sendMessage() {
  var message = messageInput.value.trim();
  var model = document.getElementById('ai-model-select').value;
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
    var res;

    if (model === 'auto' || model === 'all-auto') {
      res = await handleGlobalAuto(message, image);
    } else {
      var provider = detectProvider(model);
      if (provider === 'glm') {
        res = await callGLMApi(model, message, image);
      } else if (provider === 'qwen') {
        res = await callQwenApi(model, message, image);
      } else if (provider === '9router') {
        res = await callRouterApi(model, message, image);
      } else {
        throw new Error('Provider tidak dikenali untuk model: ' + model);
      }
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

// ===== GLM API =====

async function callGLMApi(model, question, image) {
  if (model === 'glm-auto') {
    return await handleAutoModeGLM(question, image);
  }
  var text = await callGLMApiDirect(model, question, image);
  return { text: text, model: model };
}

async function callGLMApiDirect(model, question, image) {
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
    body: JSON.stringify({ provider: 'glm', model: model, messages: messages, max_tokens: 4000, temperature: 0.7 })
  });

  if (!response.ok) {
    var err = await response.json().catch(function () { return {}; });
    if (response.status === 404) {
      throw new Error('Server AI tidak berjalan. Jalankan "npm run dev" lalu buka http://localhost:3000, atau deploy ke Vercel.');
    }
    throw new Error(err.error?.message || err.error || 'GLM API error (' + response.status + ')');
  }

  var data = await response.json();
  return data.choices?.[0]?.message?.content || 'Tidak ada respons dari GLM';
}

async function handleAutoModeGLM(question, image) {
  var listToTry = GLM_AUTO_MODELS.slice();
  if (image) {
    listToTry = ["glm-4.6v", "glm-4.6v-flash"].concat(
      listToTry.filter(function(m) { return m !== "glm-4.6v" && m !== "glm-4.6v-flash"; })
    );
  }

  var now = Date.now();
  var validModels = listToTry.filter(function(m) {
    if (globalFailedModels.has(m)) {
      var cooldownStart = modelCooldowns.get(m) || 0;
      if (now - cooldownStart < 60000) return false;
      globalFailedModels.delete(m);
      modelCooldowns.delete(m);
    }
    return true;
  });

  if (validModels.length === 0) {
    validModels = listToTry.slice();
  }

  var lastError = null;
  for (var i = 0; i < validModels.length; i++) {
    var modelToTry = validModels[i];
    console.log("[Auto Mode] Trying GLM model: " + modelToTry);
    try {
      var result = await callGLMApiDirect(modelToTry, question, image);
      if (result && result.length > 5) {
        return { text: result, model: modelToTry };
      }
      throw new Error("Respons kosong atau tidak valid");
    } catch (err) {
      console.warn("[Auto Mode] GLM Model " + modelToTry + " failed: " + err.message);
      globalFailedModels.add(modelToTry);
      modelCooldowns.set(modelToTry, Date.now());
      lastError = err;
      await new Promise(function(resolve) { setTimeout(resolve, 200); });
    }
  }

  console.log("[Auto Mode] All failed. Trying ultimate retry on best model...");
  var result = await callGLMApiDirect(listToTry[0], question, image);
  return { text: result, model: listToTry[0] };
}

// ===== QWEN API =====

async function callQwenApi(model, question, image) {
  if (model === 'qwen-auto') {
    return await handleAutoModeQwen(question, image);
  }
  var text = await callQwenApiDirect(model, question, image);
  return { text: text, model: model };
}

async function callQwenApiDirect(model, question, image) {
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
      provider: 'qwen',
      model: model,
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
    throw new Error(err.message || err.error?.message || err.error || 'Qwen API error (' + response.status + ')');
  }

  var data = await response.json();
  return data.choices?.[0]?.message?.content || 'Tidak ada respons dari Qwen';
}

async function handleAutoModeQwen(question, image) {
  var listToTry = QWEN_AUTO_MODELS.slice();
  var now = Date.now();
  var validModels = listToTry.filter(function(m) {
    if (globalFailedModels.has(m)) {
      var cooldownStart = modelCooldowns.get(m) || 0;
      if (now - cooldownStart < 60000) return false;
      globalFailedModels.delete(m);
      modelCooldowns.delete(m);
    }
    return true;
  });

  if (validModels.length === 0) {
    validModels = listToTry.slice();
  }

  var lastError = null;
  for (var i = 0; i < validModels.length; i++) {
    var modelToTry = validModels[i];
    console.log("[Auto Mode] Trying Qwen model: " + modelToTry);
    try {
      var result = await callQwenApiDirect(modelToTry, question, image);
      if (result && result.length > 5) {
        return { text: result, model: modelToTry };
      }
      throw new Error("Respons kosong atau tidak valid");
    } catch (err) {
      console.warn("[Auto Mode] Qwen Model " + modelToTry + " failed: " + err.message);
      globalFailedModels.add(modelToTry);
      modelCooldowns.set(modelToTry, Date.now());
      lastError = err;
      await new Promise(function(resolve) { setTimeout(resolve, 200); });
    }
  }

  console.log("[Auto Mode] All failed. Trying ultimate retry on best model...");
  var result = await callQwenApiDirect(listToTry[0], question, image);
  return { text: result, model: listToTry[0] };
}

// ===== 9ROUTER API =====

async function callRouterApi(model, question, image) {
  if (model === 'router-auto') {
    return await handleAutoModeRouter(question, image);
  }
  var text = await callRouterApiDirect(model, question, image);
  return { text: text, model: model };
}

async function callRouterApiDirect(model, question, image) {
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
      provider: '9router',
      model: model,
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
    throw new Error(err.message || err.error?.message || err.error || '9Router API error (' + response.status + ')');
  }

  var data = await response.json();
  return data.choices?.[0]?.message?.content || 'Tidak ada respons dari 9Router';
}

async function handleAutoModeRouter(question, image) {
  var listToTry = ROUTER_AUTO_MODELS.slice();
  if (image) {
    listToTry = ["ag/gemini-3.5-flash-low", "alibaba/deepseek-v4.1-flash", "Gacor", "glm/glm-4.6v", "ag/gemini-3-flash-agent"];
  }

  var now = Date.now();
  var validModels = listToTry.filter(function(m) {
    if (globalFailedModels.has(m)) {
      var cooldownStart = modelCooldowns.get(m) || 0;
      if (now - cooldownStart < 60000) return false;
      globalFailedModels.delete(m);
      modelCooldowns.delete(m);
    }
    return true;
  });

  if (validModels.length === 0) {
    validModels = listToTry.slice();
  }

  var lastError = null;
  for (var i = 0; i < validModels.length; i++) {
    var modelToTry = validModels[i];
    console.log("[Auto Mode] Trying 9Router model: " + modelToTry);
    try {
      var result = await callRouterApiDirect(modelToTry, question, image);
      if (result && result.length > 5) {
        return { text: result, model: modelToTry };
      }
      throw new Error("Respons kosong atau tidak valid");
    } catch (err) {
      console.warn("[Auto Mode] 9Router Model " + modelToTry + " failed: " + err.message);
      globalFailedModels.add(modelToTry);
      modelCooldowns.set(modelToTry, Date.now());
      lastError = err;
      await new Promise(function(resolve) { setTimeout(resolve, 200); });
    }
  }

  console.log("[Auto Mode] All failed. Trying ultimate retry on best model...");
  var result = await callRouterApiDirect(listToTry[0], question, image);
  return { text: result, model: listToTry[0] };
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

// ===== LOCAL STORAGE =====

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
    (model ? '<span class="model-tag">' + model + '</span>' : '') +
    '</div>';
}

function escapeHtml(text) {
  var div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// ===== INIT =====
loadChatFromStorage();
messageInput.focus();

// ===== CUSTOM SELECT DROPDOWN =====
(function () {
  var nativeSelect = document.getElementById('ai-model-select');
  if (!nativeSelect) return;

  // Hide native select
  nativeSelect.style.display = 'none';

  // Create custom dropdown structure
  var customSelect = document.createElement('div');
  customSelect.className = 'custom-select';

  // Create trigger button
  var trigger = document.createElement('button');
  trigger.className = 'custom-select-trigger';
  trigger.type = 'button';

  var valueSpan = document.createElement('span');
  valueSpan.className = 'custom-select-value';
  valueSpan.textContent = nativeSelect.options[nativeSelect.selectedIndex].text;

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

  trigger.appendChild(valueSpan);
  trigger.appendChild(arrowSvg);

  // Create options panel
  var optionsPanel = document.createElement('div');
  optionsPanel.className = 'custom-select-options';

  // Build options from native select
  var children = nativeSelect.children;
  for (var i = 0; i < children.length; i++) {
    var child = children[i];
    if (child.tagName === 'OPTGROUP') {
      // Create group label
      var groupLabel = document.createElement('div');
      groupLabel.className = 'custom-select-group-label';
      groupLabel.textContent = child.label;
      optionsPanel.appendChild(groupLabel);

      // Add options from this group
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
        optionsPanel.appendChild(optionDiv);
      }
    } else if (child.tagName === 'OPTION') {
      var optionDiv = document.createElement('div');
      optionDiv.className = 'custom-select-option';
      optionDiv.setAttribute('data-value', child.value);
      optionDiv.textContent = child.text;
      if (child.value === nativeSelect.value) {
        optionDiv.classList.add('selected');
      }
      optionsPanel.appendChild(optionDiv);
    }
  }

  customSelect.appendChild(trigger);
  customSelect.appendChild(optionsPanel);

  // Insert after native select (inside .model-selector)
  nativeSelect.parentNode.appendChild(customSelect);

  // Toggle dropdown on trigger click
  trigger.addEventListener('click', function (e) {
    e.preventDefault();
    e.stopPropagation();
    var isOpen = customSelect.classList.contains('open');

    // Close all other custom selects first
    var allSelects = document.querySelectorAll('.custom-select.open');
    for (var k = 0; k < allSelects.length; k++) {
      allSelects[k].classList.remove('open');
    }

    if (!isOpen) {
      customSelect.classList.add('open');
      // Scroll selected option into view
      var selectedOption = optionsPanel.querySelector('.custom-select-option.selected');
      if (selectedOption) {
        selectedOption.scrollIntoView({ block: 'nearest' });
      }
    }
  });

  // Handle option click
  optionsPanel.addEventListener('click', function (e) {
    var target = e.target;
    if (!target.classList.contains('custom-select-option')) return;

    var value = target.getAttribute('data-value');
    if (!value) return;

    // Update native select
    nativeSelect.value = value;

    // Update displayed text
    valueSpan.textContent = target.textContent;

    // Update selected class
    var allOptions = optionsPanel.querySelectorAll('.custom-select-option');
    for (var m = 0; m < allOptions.length; m++) {
      allOptions[m].classList.remove('selected');
    }
    target.classList.add('selected');

    // Close dropdown
    customSelect.classList.remove('open');
  });

  // Close on outside click
  document.addEventListener('click', function (e) {
    if (!customSelect.contains(e.target)) {
      customSelect.classList.remove('open');
    }
  });

  // Close on escape key
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && customSelect.classList.contains('open')) {
      customSelect.classList.remove('open');
      trigger.focus();
    }
  });

  // Sync when native select changes programmatically
  nativeSelect.addEventListener('change', function () {
    valueSpan.textContent = nativeSelect.options[nativeSelect.selectedIndex].text;
    var allOptions = optionsPanel.querySelectorAll('.custom-select-option');
    for (var n = 0; n < allOptions.length; n++) {
      allOptions[n].classList.remove('selected');
      if (allOptions[n].getAttribute('data-value') === nativeSelect.value) {
        allOptions[n].classList.add('selected');
      }
    }
  });
})();