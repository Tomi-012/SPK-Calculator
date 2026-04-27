/**
 * SPK Calculator - AI Chat Core Logic
 * Shared across all method AI chat pages
 * 
 * Each HTML page must define BEFORE including this file:
 * - METHOD_ID, METHOD_NAME, METHOD_FULL_NAME, SYSTEM_PROMPT
 */

// ===== HARDCODED API KEYS =====
var GLM_API_KEY = '1aee3ebc50544f21b7a8447465139ed6.MISUP4FzbcCfbvnK';
var ALIBABA_API_KEY = 'sk-d603d4a705224a119f915b9bf7267796';
var GLM_API_URL = 'https://api.z.ai/api/coding/paas/v4/chat/completions';
var QWEN_API_BASE = 'https://dashscope-intl.aliyuncs.com/api/v1';

// ===== STATE =====
var uploadedImageData = null;
var chatHistory = [];
var STORAGE_KEY = 'spk_chat_' + (typeof METHOD_ID !== 'undefined' ? METHOD_ID : 'default');

// ===== UI SETUP =====
var messageInput = document.getElementById('message-input');
messageInput.addEventListener('input', function() {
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

function handleImageUpload(event) {
  var file = event.target.files[0];
  if (!file) return;
  var reader = new FileReader();
  reader.onload = function(e) {
    uploadedImageData = e.target.result;
    document.getElementById('image-preview').src = e.target.result;
    document.getElementById('image-preview-container').style.display = 'flex';
  };
  reader.readAsDataURL(file);
}

function removeImage() {
  uploadedImageData = null;
  document.getElementById('image-preview-container').style.display = 'none';
  document.getElementById('image-input').value = '';
}

function sendQuickPrompt(text) {
  document.getElementById('message-input').value = text;
  sendMessage();
}

// ===== PROVIDER DETECTION =====

function detectProvider(model) {
  var m = model.toLowerCase();
  if (m.startsWith('glm-') || m.includes('glm')) return 'glm';
  if (m.startsWith('qwen') || m.includes('qwen')) return 'qwen';
  return null;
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
    var provider = detectProvider(model);
    var answer;

    if (provider === 'glm') {
      answer = await callGLMApi(model, message, image);
    } else if (provider === 'qwen') {
      answer = await callQwenApi(model, message, image);
    } else {
      throw new Error('Provider tidak dikenali untuk model: ' + model);
    }

    updateMessage(loadingId, answer, model);
    chatHistory.push({ role: 'user', content: message || '[Gambar]' });
    chatHistory.push({ role: 'assistant', content: answer });
    saveChatToStorage();

  } catch (error) {
    console.error('AI Chat Error:', error);
    updateMessage(loadingId, 'Error: ' + error.message);
  }
}

// ===== GLM API =====

async function callGLMApi(model, question, image) {
  var userContent = image ? [
    { type: 'text', text: question || 'Jelaskan soal pada gambar ini dan berikan solusi langkah demi langkah.' },
    { type: 'image_url', image_url: { url: image } }
  ] : question;

  var messages = [
    { role: 'system', content: SYSTEM_PROMPT },
    ...chatHistory.slice(-6).map(function(h) { return { role: h.role, content: h.content }; }),
    { role: 'user', content: userContent }
  ];

  var response = await fetch(GLM_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + GLM_API_KEY
    },
    body: JSON.stringify({ model: model, messages: messages, max_tokens: 4000, temperature: 0.7 })
  });

  if (!response.ok) {
    var err = await response.json().catch(function() { return {}; });
    throw new Error(err.error?.message || 'GLM API error (' + response.status + ')');
  }

  var data = await response.json();
  return data.choices?.[0]?.message?.content || 'Tidak ada respons dari GLM';
}

// ===== QWEN API =====

async function callQwenApi(model, question, image) {
  var userContent = image ? [
    { type: 'text', text: question || 'Jelaskan soal pada gambar ini dan berikan solusi langkah demi langkah.' },
    { type: 'image_url', image_url: { url: image } }
  ] : question;

  var messages = [
    { role: 'system', content: SYSTEM_PROMPT },
    ...chatHistory.slice(-6).map(function(h) { return { role: h.role, content: h.content }; }),
    { role: 'user', content: userContent }
  ];

  var endpoint = image
    ? '/services/aigc/multimodal-generation/generation'
    : '/services/aigc/text-generation/generation';

  var response = await fetch(QWEN_API_BASE + endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + ALIBABA_API_KEY
    },
    body: JSON.stringify({
      model: model,
      input: { messages: messages },
      parameters: { max_tokens: 4000, temperature: 0.7, result_format: 'message' }
    })
  });

  if (!response.ok) {
    var err = await response.json().catch(function() { return {}; });
    throw new Error(err.message || err.code || 'Qwen API error (' + response.status + ')');
  }

  var data = await response.json();
  return data.output?.choices?.[0]?.message?.content || data.output?.text || 'Tidak ada respons dari Qwen';
}

// ===== MARKDOWN + MATH RENDERING =====

function formatResponse(text) {
  if (typeof marked !== 'undefined') {
    marked.setOptions({ breaks: true, gfm: true });

    // Protect math expressions from markdown parsing
    var mathBlocks = [];
    var protectedText = text;

    // Extract display math ($$...$$) first
    protectedText = protectedText.replace(/\$\$([\s\S]*?)\$\$/g, function(match, formula) {
      var idx = mathBlocks.length;
      mathBlocks.push({ display: true, formula: formula.trim() });
      return 'MATHPLACEHOLDER' + idx + 'ENDMATH';
    });

    // Extract inline math ($...$) — not across newlines
    protectedText = protectedText.replace(/\$([^\$\n]+?)\$/g, function(match, formula) {
      var idx = mathBlocks.length;
      mathBlocks.push({ display: false, formula: formula.trim() });
      return 'MATHPLACEHOLDER' + idx + 'ENDMATH';
    });

    // Parse markdown
    var html = marked.parse(protectedText);

    // Replace math placeholders with KaTeX rendered HTML
    mathBlocks.forEach(function(block, idx) {
      var placeholder = 'MATHPLACEHOLDER' + idx + 'ENDMATH';
      var rendered = '';

      if (typeof katex !== 'undefined') {
        try {
          rendered = katex.renderToString(block.formula, {
            displayMode: block.display,
            throwOnError: false
          });
        } catch(e) {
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
  } catch(e) {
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
    messages.forEach(function(msg) {
      if (msg.role === 'user') {
        addMessage('user', msg.content, null);
      } else if (msg.role === 'assistant') {
        addMessage('ai', msg.content);
      }
    });
  } catch(e) {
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
      '<div class="ai-avatar-small">' +
        '<svg width="24" height="24" viewBox="0 0 24 24" fill="none">' +
          '<path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm0 18a8 8 0 1 1 8-8a8 8 0 0 1-8 8z" fill="currentColor"/>' +
          '<path d="M12 6v6l4 2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
        '</svg>' +
      '</div>' +
      '<div class="message-content">' +
        '<div class="loading-dots"><span></span><span></span><span></span></div>' +
      '</div>';
  } else {
    messageDiv.innerHTML =
      '<div class="ai-avatar-small">' +
        '<svg width="24" height="24" viewBox="0 0 24 24" fill="none">' +
          '<path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm0 18a8 8 0 1 1 8-8a8 8 0 0 1-8 8z" fill="currentColor"/>' +
          '<path d="M12 6v6l4 2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
        '</svg>' +
      '</div>' +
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
    '<div class="ai-avatar-small">' +
      '<svg width="24" height="24" viewBox="0 0 24 24" fill="none">' +
        '<path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm0 18a8 8 0 1 1 8-8a8 8 0 0 1-8 8z" fill="currentColor"/>' +
        '<path d="M12 6v6l4 2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
      '</svg>' +
    '</div>' +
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
