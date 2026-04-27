/**
 * SPK Calculator - VIKOR | Sistem Pendukung Keputusan
 * Standalone file â€” all code self-contained
 */

const METHODS = {
  vikor: { id: 'vikor', name: 'VIKOR', fullName: 'VIsekriterijumsko KOmpromisno Rangiranje', desc: 'Tentukan jumlah alternatif dan kriteria untuk memulai perhitungan VIKOR.', btnText: 'Hitung VIKOR', useAHP: false },
};


// ===== CURRENT METHOD =====
// Each HTML page sets window.METHOD_OVERRIDE before loading app.js
// Fallback to URL param for backwards compatibility
// Standalone: this file only contains its own method
var currentMethodId = window.METHOD_OVERRIDE ||
  new URLSearchParams(window.location.search).get('method') || 'vikor';
const METHOD = METHODS[currentMethodId] || METHODS[Object.keys(METHODS)[0]];

// ===== GEMINI API CONFIG =====



// ===== STATE =====
let state = {
  numAlt: 3,
  numCrit: 3,
  currentStep: 1,
  criteria: [],
  matrix: [],
  precisionMode: 'manual',
  ahpMatrix: [],
  ahpWeights: [],
  ahpCR: 0,
  ahpPriorities: [],
  ahpSubKriteriaRanges: [],
  ahpSubKriteriaData: [],
  ahpAlternatives: [],
  vikorV: 0.5,
  waspasLambda: 0.5,
  prometheeType: 'usual',
};

const typeDetectionCache = {};
let debounceTimer = null;

// ===== UTILITY =====
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function R4(val) {
  if (state.precisionMode === 'manual')
    return Math.floor(val * 10000 + 1e-8) / 10000;
  if (state.precisionMode === 'manual3')
    return Math.floor(val * 1000 + 1e-8) / 1000;
  return val;
}

function R3(val) {
  if (state.precisionMode === 'manual')
    return Math.floor(val * 1000 + 1e-8) / 1000;
  if (state.precisionMode === 'manual3')
    return Math.floor(val * 1000 + 1e-8) / 1000;
  return val;
}

function fmt(val) {
  if (state.precisionMode === 'manual3')
    return val.toFixed(3);
  return val.toFixed(4);
}

function fmt3(val) {
  var s = val.toFixed(3);
  s = s.replace(/(\.\d*?)0+$/, '$1');
  s = s.replace(/\.$/, '');
  return s;
}

// ===== PRECISION MODE =====
function setPrecision(mode) {
  state.precisionMode = mode;
  document.getElementById('prec-manual').className =
    'type-btn' + (mode === 'manual' ? ' active-benefit' : '');
  document.getElementById('prec-manual3').className =
    'type-btn' + (mode === 'manual3' ? ' active-benefit' : '');
  document.getElementById('prec-max').className =
    'type-btn' + (mode === 'max' ? ' active-benefit' : '');
}

// setPrometheeType moved to methods/promethee.js

// ===== GEMINI API DETECTION =====
async function detectTypeWithAI(name) {
  const cacheKey = name.toLowerCase().trim();
  if (typeDetectionCache[cacheKey]) return typeDetectionCache[cacheKey];

  try {
    const response = await fetch('../api/detect-type', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: name })
    });

    if (!response.ok) {
      console.warn('API error, using fallback');
      return detectTypeFallback(name);
    }

    const data = await response.json();
    if (data.success && data.type) {
      typeDetectionCache[cacheKey] = data.type;
      return data.type;
    }
    return detectTypeFallback(name);
  } catch (error) {
    console.warn('Detect type error:', error.message);
    return detectTypeFallback(name);
  }
}

const detectTypeWithGemini = detectTypeWithAI;

function detectTypeFallback(name) {
  const lower = name.toLowerCase();
  const costKeywords = [
    'harga', 'biaya', 'jarak', 'waktu', 'pengeluaran', 'ongkos', 'tarif',
    'kerusakan', 'rugi', 'kerugian', 'hutang', 'kredit', 'cacat', 'risiko',
    'resiko', 'susut', 'penyusutan', 'kriminalitas', 'macet', 'kemacetan',
    'bunga', 'pajak', 'denda', 'kekurangan', 'keluhan', 'komplain',
    'keterlambatan', 'lambat', 'cicilan',
  ];
  const benefitKeywords = [
    'kualitas', 'kapasitas', 'layanan', 'stok', 'nilai', 'skor', 'performa',
    'rating', 'kecepatan', 'kepuasan', 'laba', 'keuntungan', 'untung',
    'pendapatan', 'penghasilan', 'gaji', 'fasilitas', 'pengalaman', 'garansi',
    'prestasi', 'keamanan', 'kenyamanan', 'omset', 'omzet', 'keindahan',
    'estetika', 'ketahanan', 'awet', 'akreditasi', 'kesehatan', 'reputasi',
    'kepercayaan', 'bonus', 'diskon', 'potongan',
  ];
  if (costKeywords.some((k) => lower.includes(k))) return 'cost';
  if (benefitKeywords.some((k) => lower.includes(k))) return 'benefit';
  return 'benefit';
}

// ===== STEP NAVIGATION =====
function updateStepLabels() {
  if (METHOD.useAHP) {
    document.getElementById('step-label-1').textContent = 'Konfigurasi';
    document.getElementById('step-label-2').textContent = 'Perbandingan Berpasangan';
    document.getElementById('step-label-3').textContent = 'Matriks SubKriteria';
    document.getElementById('step-label-4').textContent = 'Data & Hasil';
    setTimeout(function () {
      var el3 = document.getElementById('step-indicator-3');
      var el4 = document.getElementById('step-indicator-4');
      var el5 = document.getElementById('step-indicator-5');
      if (el3) el3.style.display = '';
      if (el4) el4.style.display = '';
      if (el5) el5.style.display = 'none';
      var line3 = document.getElementById('step-line-3');
      var line4 = document.getElementById('step-line-4');
      if (line3) line3.style.display = '';
      if (line4) line4.style.display = 'none';
    }, 100);
  } else {
    document.getElementById('step-label-1').textContent = 'Konfigurasi';
    document.getElementById('step-label-2').textContent = 'Kriteria & Bobot';
    document.getElementById('step-label-3').textContent = 'Matriks Nilai';
    document.getElementById('step-label-4').textContent = 'Hasil';
    var el3 = document.getElementById('step-indicator-3');
    var el4 = document.getElementById('step-indicator-4');
    var el5 = document.getElementById('step-indicator-5');
    if (el3) el3.style.display = '';
    if (el4) el4.style.display = '';
    if (el5) el5.style.display = 'none';
    var line3 = document.getElementById('step-line-3');
    var line4 = document.getElementById('step-line-4');
    if (line3) line3.style.display = '';
    if (line4) line4.style.display = 'none';
  }
}

function goToStep(targetStep) {
  if (targetStep === 1) {
    var ahpBtnRow = document.getElementById('ahp-btn-row');
    if (ahpBtnRow) ahpBtnRow.style.display = 'none';
    var normalBtnRow = document.getElementById('normal-btn-row');
    if (normalBtnRow) normalBtnRow.style.display = 'flex';
  }

  if (targetStep === 2) {
    const na = parseInt(document.getElementById('num-alternatives').value);
    const nc = parseInt(document.getElementById('num-criteria').value);
    if (na < 2 || na > 20 || nc < 2 || nc > 15) {
      alert('Jumlah alternatif harus 2\u201320 dan kriteria 2\u201315.');
      return;
    }
    state.numAlt = na;
    state.numCrit = nc;
    updateStepLabels();
    if (METHOD.useAHP) {
      // Only rebuild if step 2 was never calculated
      var alreadyCalculated = state.ahpPriorities && state.ahpPriorities.length === nc;
      if (!alreadyCalculated) {
        buildAHPStep2();
      } else {
        // Ensure AHP section is visible when going back
        var criteriaSection = document.getElementById('criteria-section');
        if (criteriaSection) criteriaSection.style.display = 'none';
        var ahpSection = document.getElementById('ahp-section');
        if (ahpSection) ahpSection.style.display = '';
        var ahpBtn = document.getElementById('ahp-btn-row');
        if (ahpBtn) ahpBtn.style.display = 'flex';
        var normBtn = document.getElementById('normal-btn-row');
        if (normBtn) normBtn.style.display = 'none';
      }
    } else buildCriteriaTable();
  }

  if (targetStep === 3) {
    var step3 = document.getElementById('step-3');
    var step3NonAhp = document.getElementById('step-3-non-ahp');
    if (METHOD.useAHP) {
      step3.classList.add('active');
      if (step3NonAhp) step3NonAhp.classList.remove('active');
      if (!state.ahpSubKriteriaRanges || state.ahpSubKriteriaRanges.length === 0) {
        goToAHPSubKriteriaStep();
      }
    } else {
      if (step3NonAhp) {
        // Legacy: separate step-3-non-ahp panel exists
        step3.classList.remove('active');
        step3NonAhp.classList.add('active');
      } else {
        // Dedicated HTML page: step-3 IS the matrix step
        step3.classList.add('active');
      }
      if (!collectCriteriaData()) return;
      buildMatrixTable();
    }
  }

  if (targetStep === 4) {
    if (METHOD.useAHP) {
      // AHP step 4 = Data & Hasil
    } else {
      if (!collectMatrixData()) return;
    }
  }

  const maxSteps = 4;
  const nonAhpPanel = document.getElementById('step-3-non-ahp');
  
  for (let s = 1; s <= maxSteps; s++) {
    const el = document.getElementById('step-indicator-' + s);
    let panel = document.getElementById('step-' + s);
    if (!el || !panel) continue;
    
    el.classList.remove('active', 'completed');
    panel.classList.remove('active');
    
    // For non-AHP step 3, use the separate panel
    if (s === 3 && !METHOD.useAHP && nonAhpPanel) {
      panel = nonAhpPanel;
    }
    
    if (s < targetStep) el.classList.add('completed');
    if (s === targetStep) {
      el.classList.add('active');
      panel.classList.add('active');
    }
    if (s < maxSteps) {
      const line = document.getElementById('step-line-' + s);
      if (line) line.classList.toggle('completed', s < targetStep);
    }
  }

  state.currentStep = targetStep;
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ===== NUMBER ADJUST =====
function adjustNum(id, delta) {
  const el = document.getElementById(id);
  let val = parseInt(el.value) + delta;
  val = Math.max(parseInt(el.min), Math.min(parseInt(el.max), val));
  el.value = val;
  updateConfigPreview();
}

// ===== CONFIG PREVIEW =====
function updateConfigPreview() {
  const na = parseInt(document.getElementById('num-alternatives').value) || 0;
  const nc = parseInt(document.getElementById('num-criteria').value) || 0;
  const container = document.getElementById('preview-chips');
  let html = '';
  for (let i = 1; i <= na; i++)
    html += '<span class="chip chip-alt">A' + i + '</span>';
  for (let j = 1; j <= nc; j++)
    html += '<span class="chip chip-crit">C' + j + '</span>';
  container.innerHTML = html;
}

// ===== RANDOM WEIGHTS =====
function generateRandomWeights(nc) {
  let randomInts = [];
  for (let i = 0; i < nc; i++)
    randomInts.push(Math.floor(Math.random() * 20) + 1);
  const sum = randomInts.reduce(function (a, b) {
    return a + b;
  }, 0);
  let weights = randomInts.map(function (n) {
    return Math.round((n / sum) * 100) / 100;
  });
  const currentSum =
    Math.round(
      weights.reduce(function (a, b) {
        return a + b;
      }, 0) * 100,
    ) / 100;
  const diff = Math.round((1.0 - currentSum) * 100) / 100;
  if (diff !== 0) {
    let maxIdx = 0;
    for (let i = 1; i < weights.length; i++)
      if (weights[i] > weights[maxIdx]) maxIdx = i;
    weights[maxIdx] = Math.round((weights[maxIdx] + diff) * 100) / 100;
    if (weights[maxIdx] < 0.01) weights[maxIdx] = 0.01;
  }
  return weights.map(function (w) {
    return Math.round(w * 10000) / 10000;
  });
}

// ===== BUILD CRITERIA TABLE (non-AHP) =====
function buildCriteriaTable() {
  var nc = state.numCrit;
  var oldCriteria = state.criteria.slice();
  state.criteria = [];
  var defaultWeights = generateRandomWeights(nc);

  for (var j = 0; j < nc; j++) {
    var old = oldCriteria[j] || {};
    state.criteria.push({
      label: 'C' + (j + 1),
      name: old.name || '',
      type: old.type || 'benefit',
      weight:
        old.weight !== undefined && old.weight !== ''
          ? old.weight
          : defaultWeights[j],
    });
  }

  var rows = '';
  for (var j = 0; j < nc; j++) {
    var c = state.criteria[j];
    rows +=
      '<tr>' +
      '<td><span class="label-crit">' +
      c.label +
      '</span></td>' +
      '<td><input type="text" class="form-input" id="crit-name-' +
      j +
      '" placeholder="Nama Kriteria (contoh: Harga, Kualitas)" value="' +
      escapeHtml(c.name) +
      '" oninput="onCritNameChange(' +
      j +
      ')" autocomplete="off" /></td>' +
      '<td><div class="type-toggle" id="type-toggle-' +
      j +
      '">' +
      '<button class="type-btn ' +
      (c.type === 'cost' ? 'active-cost' : '') +
      '" id="type-cost-' +
      j +
      '" onclick="setType(' +
      j +
      ', \'cost\')" title="Cost: nilai lebih kecil lebih baik">Cost</button>' +
      '<button class="type-btn ' +
      (c.type === 'benefit' ? 'active-benefit' : '') +
      '" id="type-benefit-' +
      j +
      '" onclick="setType(' +
      j +
      ', \'benefit\')" title="Benefit: nilai lebih besar lebih baik">Benefit</button>' +
      '</div></td>' +
      '<td><input type="number" class="form-input" id="crit-weight-' +
      j +
      '" placeholder="0.0" value="' +
      c.weight +
      '" step="0.001" min="0" max="1" oninput="updateWeightValidator()" style="max-width:110px;" /></td>' +
      '</tr>';
  }

  document.getElementById('criteria-table-wrapper').innerHTML =
    '<table class="criteria-table"><thead><tr><th style="width:60px">ID</th><th>Nama Kriteria</th><th style="width:160px">Sifat</th><th style="width:130px">Bobot (w)</th></tr></thead><tbody>' +
    rows +
    '</tbody></table>';

  document.getElementById('criteria-section').style.display = '';
  var ahpSec = document.getElementById('ahp-section');
  if (ahpSec) ahpSec.style.display = 'none';

  var ahpBtnRow = document.getElementById('ahp-btn-row');
  if (ahpBtnRow) ahpBtnRow.style.display = 'none';
  var normalBtnRow = document.getElementById('normal-btn-row');
  if (normalBtnRow) normalBtnRow.style.display = 'flex';

  updateWeightValidator();
}

function onCritNameChange(j) {
  var name = document.getElementById('crit-name-' + j).value.trim();
  state.criteria[j].name = name;
  if (name) {
    var costBtn = document.getElementById('type-cost-' + j);
    var benefitBtn = document.getElementById('type-benefit-' + j);
    if (!costBtn || !benefitBtn) return;
    costBtn.innerHTML = '<span class="loading-dots">...</span>';
    benefitBtn.innerHTML = '<span class="loading-dots">...</span>';
    costBtn.disabled = true;
    benefitBtn.disabled = true;
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(async function () {
      try {
        var detected = await detectTypeWithGemini(name);
        setType(j, detected);
      } catch (e) {
        setType(j, 'benefit');
      } finally {
        costBtn.innerHTML = 'Cost';
        benefitBtn.innerHTML = 'Benefit';
        costBtn.disabled = false;
        benefitBtn.disabled = false;
      }
    }, 500);
  }
}

function setType(j, type) {
  state.criteria[j].type = type;
  var costBtn = document.getElementById('type-cost-' + j);
  var benefitBtn = document.getElementById('type-benefit-' + j);
  costBtn.innerHTML = 'Cost';
  benefitBtn.innerHTML = 'Benefit';
  costBtn.disabled = false;
  benefitBtn.disabled = false;
  costBtn.className = 'type-btn' + (type === 'cost' ? ' active-cost' : '');
  benefitBtn.className =
    'type-btn' + (type === 'benefit' ? ' active-benefit' : '');
}

// ===== WEIGHT VALIDATOR =====
function updateWeightValidator() {
  var total = 0;
  for (var j = 0; j < state.numCrit; j++) {
    var el = document.getElementById('crit-weight-' + j);
    total += parseFloat(el ? el.value : 0) || 0;
  }
  total = Math.round(total * 10000) / 10000;

  var totalEl = document.getElementById('wv-total');
  var barEl = document.getElementById('wv-bar');
  var statusEl = document.getElementById('wv-status');
  var btnNext = document.getElementById('btn-to-step3');

  totalEl.textContent = total.toFixed(4);
  barEl.style.width = Math.min(total * 100, 110) + '%';

  var exact = Math.abs(total - 1.0) < 0.0001;
  var over = total > 1.0001;
  barEl.classList.toggle('exact', exact);
  barEl.classList.toggle('over', over);
  statusEl.classList.remove('ok', 'err', 'warn');

  if (exact) {
    statusEl.textContent = '\u2713 Total bobot valid! Anda dapat melanjutkan.';
    statusEl.classList.add('ok');
    btnNext.disabled = false;
  } else if (over) {
    statusEl.textContent =
      '\u26A0 Total melebihi 1.0 (lebih ' +
      (total - 1).toFixed(4) +
      '). Kurangi bobot.';
    statusEl.classList.add('warn');
    btnNext.disabled = true;
  } else {
    statusEl.textContent =
      '\u2717 Kurang ' +
      (1 - total).toFixed(4) +
      ' lagi untuk mencapai total 1.0.';
    statusEl.classList.add('err');
    btnNext.disabled = true;
  }
}

function autoDistributeWeights() {
  var nc = state.numCrit;
  var randomWeights = generateRandomWeights(nc);
  for (var j = 0; j < nc; j++) {
    document.getElementById('crit-weight-' + j).value = randomWeights[j];
  }
  updateWeightValidator();
}

// ===== COLLECT CRITERIA DATA =====
function collectCriteriaData() {
  var nc = state.numCrit;
  for (var j = 0; j < nc; j++) {
    var name = document.getElementById('crit-name-' + j).value.trim();
    var weight = parseFloat(document.getElementById('crit-weight-' + j).value);
    if (!name) {
      alert('Nama kriteria C' + (j + 1) + ' belum diisi.');
      return false;
    }
    if (isNaN(weight) || weight <= 0) {
      alert('Bobot C' + (j + 1) + ' tidak valid.');
      return false;
    }
    state.criteria[j].name = name;
    state.criteria[j].weight = weight;
  }
  var total = state.criteria.reduce(function (s, c) {
    return s + c.weight;
  }, 0);
  if (Math.abs(total - 1.0) > 0.0001) {
    alert('Total bobot = ' + total.toFixed(4) + '. Harus tepat 1.0000!');
    return false;
  }
  return true;
}

// ===== BUILD MATRIX TABLE =====
function buildMatrixTable() {
  var na = state.numAlt,
    nc = state.numCrit;
  var oldMatrix = state.matrix;
  state.matrix = [];
  for (var i = 0; i < na; i++) {
    state.matrix[i] = [];
    for (var j = 0; j < nc; j++) {
      state.matrix[i][j] =
        oldMatrix[i] && oldMatrix[i][j] !== undefined ? oldMatrix[i][j] : '';
    }
  }

  var header = '<tr><th>Alternatif</th>';
  for (var j = 0; j < nc; j++) {
    var c = state.criteria[j];
    header +=
      '<th>' +
      escapeHtml(c.label) +
      ': ' +
      escapeHtml(c.name) +
      '<br/><span class="type-badge ' +
      c.type +
      '">' +
      c.type.toUpperCase() +
      '</span>' +
      '<span style="font-size:0.7rem;color:var(--text-muted);font-weight:400;"> w=' +
      c.weight.toFixed(4) +
      '</span></th>';
  }
  header += '</tr>';

  var rows = '';
  for (var i = 0; i < na; i++) {
    rows += '<tr><td><span class="label-alt">A' + (i + 1) + '</span></td>';
    for (var j = 0; j < nc; j++) {
      rows +=
        '<td><input type="number" class="form-input" id="m-' +
        i +
        '-' +
        j +
        '" placeholder="0" value="' +
        state.matrix[i][j] +
        '" step="any" min="0" oninput="state.matrix[' +
        i +
        '][' +
        j +
        ']=this.value" /></td>';
    }
    rows += '</tr>';
  }

  document.getElementById('matrix-table-wrapper').innerHTML =
    '<div class="table-scroll-wrapper"><table class="decision-table"><thead>' +
    header +
    '</thead><tbody>' +
    rows +
    '</tbody></table></div>';
}

// ===== COLLECT MATRIX DATA =====
function collectMatrixData() {
  var na = state.numAlt,
    nc = state.numCrit;
  for (var i = 0; i < na; i++) {
    for (var j = 0; j < nc; j++) {
      var val = parseFloat(document.getElementById('m-' + i + '-' + j).value);
      if (isNaN(val) || val < 0) {
        alert(
          'Nilai A' +
            (i + 1) +
            '-' +
            state.criteria[j].label +
            ' belum diisi atau tidak valid.',
        );
        return false;
      }
      state.matrix[i][j] = val;
    }
  }
  return true;
}

// ===== CALCULATE DISPATCHER =====
window.calculateAndShowResults = function() {
  if (METHOD.id === 'ahp') {
    goToAHPSubKriteriaStep();
    return;
  }
  
  if (!collectMatrixData()) return;
  
  // Dynamic lookup: each page only loads its own method JS
  var fn = window['calculate' + METHOD.name];
  if (fn) fn();
  goToStep(4);
}

// ===== SHARED HELPERS =====
function getCommonData() {
  return {
    na: state.numAlt,
    nc: state.numCrit,
    crit: state.criteria,
    mat: state.matrix,
  };
}

function getColMaxMin(mat, nc) {
  var colMax = [],
    colMin = [];
  for (var j = 0; j < nc; j++) {
    var colVals = mat.map(function (row) {
      return row[j];
    });
    colMax[j] = Math.max.apply(null, colVals);
    colMin[j] = Math.min.apply(null, colVals);
  }
  return { colMax: colMax, colMin: colMin };
}

// ===== SHARED RENDER HELPERS =====
function renderBanner(winner, methodName, scoreLabel) {
  return (
    '<div class="result-summary-banner">' +
    '<div class="banner-icon">\uD83C\uDFC6</div><div>' +
    '<div class="banner-title">Alternatif Terpilih (' +
    methodName +
    ')</div>' +
    '<div class="banner-alt">' +
    winner.alt +
    '</div>' +
    '<div class="banner-sub">' +
    scoreLabel +
    ': <strong style="color:var(--green-light);font-family:var(--font-mono)">' +
    fmt(winner.score) +
    '</strong></div>' +
    '</div></div>'
  );
}

function renderOriginalMatrix(mat, crit, colMax, colMin) {
  var na = mat.length,
    nc = crit.length;
  var ths = '';
  for (var j = 0; j < nc; j++)
    ths +=
      '<th>' +
      crit[j].label +
      '<br/><span style="font-size:0.7rem;opacity:0.7">' +
      escapeHtml(crit[j].name) +
      '</span></th>';
  var trs = '';
  for (var i = 0; i < na; i++) {
    trs += '<tr><td><span class="label-alt">A' + (i + 1) + '</span></td>';
    for (var j = 0; j < nc; j++)
      trs +=
        '<td class="norm-value" style="color:var(--amber-light)">' +
        fmt(mat[i][j]) +
        '</td>';
    trs += '</tr>';
  }
  var maxR = '';
  for (var j = 0; j < nc; j++)
    maxR +=
      '<td><span class="minmax-chip chip-max">MAX: ' +
      colMax[j] +
      '</span></td>';
  var minR = '';
  for (var j = 0; j < nc; j++)
    minR +=
      '<td><span class="minmax-chip chip-min">MIN: ' +
      colMin[j] +
      '</span></td>';
  return (
    '<div class="result-section"><div class="result-card">' +
    '<div class="result-title"><svg class="icon" width="18" height="18" viewBox="0 0 24 24" fill="none"><rect x="3" y="3" width="18" height="18" rx="2" stroke="currentColor" stroke-width="2"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18" stroke="currentColor" stroke-width="2"/></svg> Langkah 1 \u2014 Matriks Keputusan Awal (X)</div>' +
    '<div class="table-scroll-wrapper"><table class="norm-table" style="--cyan-light:var(--amber-light)"><thead><tr><th>Alternatif</th>' +
    ths +
    '</tr></thead><tbody>' +
    trs +
    '</tbody>' +
    '<tfoot><tr><td style="font-size:0.72rem;color:var(--text-muted);font-weight:600">MAX</td>' +
    maxR +
    '</tr>' +
    '<tr><td style="font-size:0.72rem;color:var(--text-muted);font-weight:600">MIN</td>' +
    minR +
    '</tr></tfoot></table></div></div></div>'
  );
}

function renderNormMatrix(R, crit, title, formula) {
  var na = R.length,
    nc = crit.length;
  var ths = '';
  for (var j = 0; j < nc; j++)
    ths +=
      '<th>' +
      crit[j].label +
      '<br/><span class="type-badge ' +
      crit[j].type +
      '" style="font-size:0.6rem">' +
      crit[j].type +
      '</span></th>';
  var trs = '';
  for (var i = 0; i < na; i++) {
    trs += '<tr><td><span class="label-alt">A' + (i + 1) + '</span></td>';
    for (var j = 0; j < nc; j++)
      trs += '<td><span class="norm-value">' + fmt(R[i][j]) + '</span></td>';
    trs += '</tr>';
  }
  return (
    '<div class="result-section"><div class="result-card">' +
    '<div class="result-title"><svg class="icon" width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M22 12h-4l-3 9L9 3l-3 9H2" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg> ' +
    title +
    '</div>' +
    '<p style="font-size:0.8rem;color:var(--text-secondary);margin-bottom:1rem;">Rumus: <code style="background:rgba(255,255,255,0.06);padding:0.2rem 0.5rem;border-radius:4px;font-family:var(--font-mono)">' +
    formula +
    '</code></p>' +
    '<div class="table-scroll-wrapper"><table class="norm-table"><thead><tr><th>Alternatif</th>' +
    ths +
    '</tr></thead><tbody>' +
    trs +
    '</tbody></table></div></div></div>'
  );
}

function renderGenericTable(title, icon, headers, bodyRows) {
  var ths = '';
  for (var h = 0; h < headers.length; h++) ths += '<th>' + headers[h] + '</th>';
  return (
    '<div class="result-section"><div class="result-card">' +
    '<div class="result-title">' +
    icon +
    ' ' +
    title +
    '</div>' +
    '<div class="table-scroll-wrapper"><table class="norm-table"><thead><tr>' +
    ths +
    '</tr></thead><tbody>' +
    bodyRows +
    '</tbody></table></div></div></div>'
  );
}

function renderRanking(ranked, methodName) {
  var rows = '';
  for (var rank = 0; rank < ranked.length; rank++) {
    var item = ranked[rank];
    var isWinner = rank === 0;
    var bc =
      rank === 0
        ? 'rank-1'
        : rank === 1
          ? 'rank-2'
          : rank === 2
            ? 'rank-3'
            : 'rank-other';
    var pct =
      ranked[0].score !== 0
        ? ((item.score / ranked[0].score) * 100).toFixed(1)
        : '0';
    rows +=
      '<tr class="' +
      (isWinner ? 'rank-winner' : '') +
      '">' +
      '<td><span class="rank-badge ' +
      bc +
      '">' +
      (rank + 1) +
      '</span></td>' +
      '<td><span class="label-alt">' +
      item.alt +
      '</span>' +
      (isWinner
        ? '<span class="winner-badge">\uD83C\uDFC6 Terbaik</span>'
        : '') +
      '</td>' +
      '<td class="rank-score">' +
      fmt(item.score) +
      '</td>' +
      '<td><div style="background:rgba(52,211,153,0.15);border-radius:99px;height:8px;overflow:hidden;min-width:100px;max-width:160px;margin:0 auto">' +
      '<div style="height:100%;border-radius:99px;background:linear-gradient(90deg,var(--green),var(--cyan));width:' +
      pct +
      '%"></div></div></td></tr>';
  }
  return (
    '<div class="result-section"><div class="result-card">' +
    '<div class="result-title"><svg class="icon" width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M18 20V10M12 20V4M6 20v-6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg> Ranking Akhir \u2014 ' +
    methodName +
    '</div>' +
    '<div class="table-scroll-wrapper"><table class="ranking-table"><thead><tr><th style="width:60px">Rank</th><th>Alternatif</th><th>Nilai Preferensi</th><th>Proporsi</th></tr></thead><tbody>' +
    rows +
    '</tbody></table></div></div></div>'
  );
}

function renderRankingAsc(ranked, methodName, label) {
  var rows = '';
  var maxQ = ranked.length > 0 ? ranked[ranked.length - 1].score : 1;
  if (maxQ === 0) maxQ = 1;
  for (var rank = 0; rank < ranked.length; rank++) {
    var item = ranked[rank];
    var isWinner = rank === 0;
    var bc =
      rank === 0
        ? 'rank-1'
        : rank === 1
          ? 'rank-2'
          : rank === 2
            ? 'rank-3'
            : 'rank-other';
    var pct = ((1 - item.score / maxQ) * 100).toFixed(1);
    if (pct < 5) pct = '5';
    rows +=
      '<tr class="' +
      (isWinner ? 'rank-winner' : '') +
      '">' +
      '<td><span class="rank-badge ' +
      bc +
      '">' +
      (rank + 1) +
      '</span></td>' +
      '<td><span class="label-alt">' +
      item.alt +
      '</span>' +
      (isWinner
        ? '<span class="winner-badge">\uD83C\uDFC6 Terbaik</span>'
        : '') +
      '</td>' +
      '<td class="rank-score">' +
      fmt(item.score) +
      '</td>' +
      '<td><div style="background:rgba(52,211,153,0.15);border-radius:99px;height:8px;overflow:hidden;min-width:100px;max-width:160px;margin:0 auto">' +
      '<div style="height:100%;border-radius:99px;background:linear-gradient(90deg,var(--green),var(--cyan));width:' +
      pct +
      '%"></div></div></td></tr>';
  }
  return (
    '<div class="result-section"><div class="result-card">' +
    '<div class="result-title"><svg class="icon" width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M18 20V10M12 20V4M6 20v-6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg> Ranking Akhir \u2014 ' +
    methodName +
    ' (' +
    label +
    ' terendah = terbaik)</div>' +
    '<div class="table-scroll-wrapper"><table class="ranking-table"><thead><tr><th style="width:60px">Rank</th><th>Alternatif</th><th>' +
    label +
    '</th><th>Proporsi</th></tr></thead><tbody>' +
    rows +
    '</tbody></table></div></div></div>'
  );
}

var ICON_TABLE =
  '<svg class="icon" width="18" height="18" viewBox="0 0 24 24" fill="none"><rect x="3" y="3" width="18" height="18" rx="2" stroke="currentColor" stroke-width="2"/><path d="M3 9h18M9 3v18" stroke="currentColor" stroke-width="2"/></svg>';
var ICON_CALC =
  '<svg class="icon" width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M4 6h16M4 12h16M4 18h7" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
var ICON_CHART =
  '<svg class="icon" width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M22 12h-4l-3 9L9 3l-3 9H2" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
var ICON_PLUS =
  '<svg class="icon" width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M12 2v20M2 12h20" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
var ICON_SCALE =
  '<svg class="icon" width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M3 6l6 6-6 6M21 6l-6 6 6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M8 12h8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

// ===== METHOD-SPECIFIC PARAMS UI =====
// Each method file can set window.setupMethodParams to inject custom UI
function setupMethodParams() {
  var paramsDiv = document.getElementById('method-params');
  if (!paramsDiv) return;
  if (typeof window.setupMethodParamsOverride === 'function') {
    window.setupMethodParamsOverride();
  } else {
    paramsDiv.style.display = 'none';
    paramsDiv.innerHTML = '';
  }
}

// ===== RESET =====
function resetApp() {
  state = {
    numAlt: 3,
    numCrit: 3,
    currentStep: 1,
    criteria: [],
    matrix: [],
    precisionMode: 'manual',
    ahpMatrix: [],
    ahpWeights: [],
    ahpCR: 0,
    ahpPriorities: [],
    ahpSubKriteriaRanges: [],
    ahpSubKriteriaData: [],
    ahpAlternatives: [],
    vikorV: 0.5,
    waspasLambda: 0.5,
    prometheeType: 'usual',
  };
  document.getElementById('num-alternatives').value = 3;
  document.getElementById('num-criteria').value = 3;
  updateConfigPreview();
  setPrecision('manual');
  goToStep(1);
  var results = document.getElementById('results-table-container');
  if (results) results.innerHTML = '';
  var resultsAlt = document.getElementById('results-area');
  if (resultsAlt) resultsAlt.innerHTML = '';
}

// ===== INIT =====
document.addEventListener('DOMContentLoaded', function () {
  var titleEl = document.getElementById('page-title');
  if (titleEl)
    titleEl.textContent = 'SPK-' + METHOD.name + ' | ' + METHOD.fullName;

  var headerName = document.getElementById('header-method-name');
  if (headerName) headerName.textContent = 'SPK-' + METHOD.name;

  var headerFull = document.getElementById('header-method-full');
  if (headerFull) headerFull.textContent = METHOD.fullName;

  var step1Desc = document.getElementById('step1-desc');
  if (step1Desc) step1Desc.textContent = METHOD.desc;

  var btnText = document.getElementById('btn-calc-text');
  if (btnText) btnText.textContent = METHOD.btnText;

  if (METHOD.useAHP) {
    var s2t = document.getElementById('step2-title');
    if (s2t) s2t.textContent = 'Perbandingan Berpasangan (AHP)';
    var s2d = document.getElementById('step2-desc');
    if (s2d)
      s2d.textContent =
        'Isi nama kriteria dan matriks perbandingan berpasangan menggunakan skala Saaty (1-9).';
    updateStepLabels();
  }

  setupMethodParams();
  updateConfigPreview();

  ['num-alternatives', 'num-criteria'].forEach(function (id) {
    document.getElementById(id).addEventListener('input', updateConfigPreview);
    document.getElementById(id).addEventListener('change', updateConfigPreview);
  });
});

// ===== METHOD-SPECIFIC CALCULATION =====
/**
 * SPK Calculator â€” methods/vikor.js
 * Metode: VIKOR (VIsekriterijumsko KOmpromisno Rangiranje)
 * -------------------------------------------
 * Bergantung pada (dari app.js):
 *   - state, getCommonData(), getColMaxMin()
 *   - R4(), R3(), fmt(), fmt3(), escapeHtml()
 *   - renderBanner(), renderOriginalMatrix(), renderGenericTable(), renderRankingAsc()
 *   - ICON_CHART, ICON_CALC
 */

function calculateVIKOR() {
  var d = getCommonData(),
    na = d.na,
    nc = d.nc,
    crit = d.crit,
    mat = d.mat;
  var mm = getColMaxMin(mat, nc),
    colMax = mm.colMax,
    colMin = mm.colMin;
  var v = state.vikorV;

  // f* and f-
  var fStar = [],
    fMinus = [];
  for (var j = 0; j < nc; j++) {
    var col = [];
    for (var i = 0; i < na; i++) col.push(mat[i][j]);
    if (crit[j].type === 'benefit') {
      fStar[j] = Math.max.apply(null, col);
      fMinus[j] = Math.min.apply(null, col);
    } else {
      fStar[j] = Math.min.apply(null, col);
      fMinus[j] = Math.max.apply(null, col);
    }
  }

  // S and R
  var S = [],
    Ri = [];
  for (var i = 0; i < na; i++) {
    var si = 0,
      ri = 0;
    for (var j = 0; j < nc; j++) {
      var diff = fStar[j] - fMinus[j];
      var val =
        diff !== 0
          ? R4(
              (crit[j].weight * Math.abs(fStar[j] - mat[i][j])) /
                Math.abs(diff),
            )
          : 0;
      si += val;
      ri = Math.max(ri, val);
    }
    S[i] = R4(si);
    Ri[i] = R4(ri);
  }

  var Sstar = Math.min.apply(null, S),
    Sminus = Math.max.apply(null, S);
  var Rstar = Math.min.apply(null, Ri),
    Rminus = Math.max.apply(null, Ri);

  // Q
  var Q = [];
  for (var i = 0; i < na; i++) {
    var sN = Sminus - Sstar !== 0 ? (S[i] - Sstar) / (Sminus - Sstar) : 0;
    var rN = Rminus - Rstar !== 0 ? (Ri[i] - Rstar) / (Rminus - Rstar) : 0;
    Q[i] = R4(v * sN + (1 - v) * rN);
  }

  // Rank ascending (lowest Q = best)
  var ranked = Q.map(function (q, i) {
    return { alt: 'A' + (i + 1), score: q };
  }).sort(function (a, b) {
    return a.score - b.score;
  });

  var html = renderBanner(ranked[0], 'VIKOR', 'Nilai Q terendah (terbaik)');
  html += renderOriginalMatrix(mat, crit, colMax, colMin);

  // S, R, Q table
  var srqRows = '';
  for (var i = 0; i < na; i++) {
    srqRows +=
      '<tr><td><span class="label-alt">A' +
      (i + 1) +
      '</span></td><td>' +
      fmt(S[i]) +
      '</td><td>' +
      fmt(Ri[i]) +
      '</td><td class="norm-value" style="font-weight:700">' +
      fmt(Q[i]) +
      '</td></tr>';
  }
  html += renderGenericTable(
    'Langkah 2 \u2014 Nilai S, R, dan Q',
    ICON_CHART,
    ['Alternatif', 'S<sub>i</sub>', 'R<sub>i</sub>', 'Q<sub>i</sub>'],
    srqRows,
  );

  html +=
    '<div class="result-section"><div class="result-card">' +
    '<div class="result-title">' +
    ICON_CALC +
    ' Parameter</div>' +
    '<p style="font-size:0.82rem;color:var(--text-secondary);">v = ' +
    v +
    ' | S* = ' +
    fmt(Sstar) +
    ' | S\u207B = ' +
    fmt(Sminus) +
    ' | R* = ' +
    fmt(Rstar) +
    ' | R\u207B = ' +
    fmt(Rminus) +
    '</p>' +
    '<p style="font-size:0.78rem;color:var(--text-muted);margin-top:0.5rem;">Q<sub>i</sub> = v \u00D7 (S<sub>i</sub> - S*) / (S\u207B - S*) + (1-v) \u00D7 (R<sub>i</sub> - R*) / (R\u207B - R*)</p></div></div>';

  // Compromise conditions check (Opricovic & Tzeng)
  var DQ = na > 2 ? R4(1 / (na - 1)) : 0;
  var condC1 =
    ranked.length >= 2
      ? ranked[1].score - ranked[0].score >= DQ - 0.0001
      : true;
  var bestSIdx = 0,
    bestRIdx = 0;
  for (var i = 1; i < na; i++) {
    if (S[i] < S[bestSIdx]) bestSIdx = i;
    if (Ri[i] < Ri[bestRIdx]) bestRIdx = i;
  }
  var rankedBestIdx = parseInt(ranked[0].alt.substring(1)) - 1;
  var condC2 = rankedBestIdx === bestSIdx || rankedBestIdx === bestRIdx;
  var diffQ = ranked.length >= 2 ? R4(ranked[1].score - ranked[0].score) : 0;

  var compHtml =
    '<div class="result-section"><div class="result-card">' +
    '<div class="result-title">' +
    ICON_CALC +
    ' Uji Solusi Kompromi (Compromise Conditions)</div>' +
    '<div style="display:flex;flex-direction:column;gap:0.75rem;">' +
    '<div style="font-size:0.82rem;"><span style="color:' +
    (condC1 ? 'var(--green-light)' : 'var(--amber-light)') +
    ';font-weight:700;">' +
    (condC1 ? '\u2713' : '\u2717') +
    '</span> <strong>C1 \u2014 Acceptable Advantage:</strong> Q(' +
    (ranked.length >= 2 ? ranked[1].alt : '-') +
    ') - Q(' +
    ranked[0].alt +
    ') = ' +
    fmt(diffQ) +
    (condC1 ? ' \u2265 ' : ' < ') +
    fmt(DQ) +
    ' (DQ = 1/(n-1) = 1/' +
    (na - 1) +
    ')</div>' +
    '<div style="font-size:0.82rem;"><span style="color:' +
    (condC2 ? 'var(--green-light)' : 'var(--amber-light)') +
    ';font-weight:700;">' +
    (condC2 ? '\u2713' : '\u2717') +
    '</span> <strong>C2 \u2014 Acceptable Stability:</strong> ' +
    ranked[0].alt +
    (condC2
      ? ' juga terbaik di S atau R \u2713'
      : ' TIDAK terbaik di S maupun R') +
    '</div>';
  if (condC1 && condC2) {
    compHtml +=
      '<div style="font-size:0.82rem;padding:0.6rem 0.85rem;background:rgba(52,211,153,0.1);border-radius:8px;border-left:3px solid var(--green);color:var(--green-light);font-weight:600;">\u2713 Kedua kondisi terpenuhi \u2014 ' +
      ranked[0].alt +
      ' adalah solusi kompromi tunggal.</div>';
  } else {
    var compSet = ranked[0].alt;
    if (ranked.length >= 2) compSet += ' dan ' + ranked[1].alt;
    compHtml +=
      '<div style="font-size:0.82rem;padding:0.6rem 0.85rem;background:rgba(251,191,36,0.1);border-radius:8px;border-left:3px solid var(--amber);color:var(--amber-light);font-weight:600;">\u26A0 Tidak semua kondisi terpenuhi \u2014 ' +
      compSet +
      ' merupakan himpunan solusi kompromi.</div>';
  }
  compHtml += '</div></div></div>';
  html += compHtml;

  html += renderRankingAsc(ranked, 'VIKOR', 'Q');
  document.getElementById('results-table-container').innerHTML = html;
}

// VIKOR-specific parameter: v (majority strategy weight)
window.setupMethodParamsOverride = function() {
  var paramsDiv = document.getElementById('method-params');
  if (!paramsDiv) return;
  paramsDiv.style.display = '';
  paramsDiv.innerHTML =
    '<div class="form-group" style="margin-bottom:1.5rem;">' +
    '<label class="form-label">' +
    '<svg class="icon" width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M12 2v20M2 12h20" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' +
    ' Parameter v (bobot strategi mayoritas)</label>' +
    '<div style="display:flex;align-items:center;gap:1rem;">' +
    '<input type="range" id="vikor-v" min="0" max="1" step="0.1" value="' + state.vikorV + '" oninput="state.vikorV=parseFloat(this.value);document.getElementById(\'vikor-v-val\').textContent=this.value" style="flex:1" />' +
    '<span id="vikor-v-val" style="font-family:var(--font-mono);font-weight:600;color:var(--cyan-light);min-width:2rem">' + state.vikorV + '</span>' +
    '</div>' +
    '<span class="form-hint">v=0.5 \u2192 kompromi seimbang, v=1 \u2192 mayoritas rule, v=0 \u2192 veto</span>' +
    '</div>';
};
let uploadedImageData = null;

function openAskAIModal() {
  document.getElementById('ask-ai-modal').style.display = 'flex';
  document.getElementById('ai-question-input').value = '';
  document.getElementById('ai-image-input').value = '';
  document.getElementById('ai-image-preview').innerHTML = '';
  document.getElementById('ai-response-area').style.display = 'none';
  uploadedImageData = null;
}

function closeAskAIModal() {
  document.getElementById('ask-ai-modal').style.display = 'none';
}

function handleImageUpload(event) {
  const file = event.target.files[0];
  if (!file) return;
  
  const reader = new FileReader();
  reader.onload = function(e) {
    uploadedImageData = e.target.result;
    document.getElementById('ai-image-preview').innerHTML = 
      '<img src="' + e.target.result + '" style="max-width:100%;border-radius:8px;border:1px solid var(--border);">';
  };
  reader.readAsDataURL(file);
}

async function submitAskAI() {
  const question = document.getElementById('ai-question-input').value.trim();
  const model = document.getElementById('ai-model-select').value;
  const image = uploadedImageData;
  
  if (!question && !image) {
    alert('Masukkan pertanyaan atau gambar soal');
    return;
  }
  
  const submitBtn = document.getElementById('ai-submit-btn');
  submitBtn.disabled = true;
  submitBtn.innerHTML = '<span class="loading-dots">Mengirim...</span>';
  
  try {
    const response = await fetch('../api/ask-ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        question: question,
        image: image,
        model: model,
        method: 'vikor',
        methodInfo: {
          name: 'VIKOR',
          fullName: METHOD.fullName
        }
      })
    });
    
    if (!response.ok) {
      throw new Error('API error: ' + response.status);
    }
    
    const data = await response.json();
    
    if (data.success) {
      document.getElementById('ai-response-area').style.display = 'block';
      document.getElementById('ai-model-used').textContent = data.model + ' (' + data.provider + ')';
      document.getElementById('ai-response-content').textContent = data.answer;
    } else {
      throw new Error(data.error || 'Unknown error');
    }
  } catch (error) {
    alert('Error: ' + error.message);
  } finally {
    submitBtn.disabled = false;
    submitBtn.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M22 2L11 13M22 2l-7 20-4-4-5 9M22 2l-2 10-8 8" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg> Kirim Pertanyaan';
  }
}