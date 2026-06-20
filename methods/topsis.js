/**
 * SPK Calculator - TOPSIS | Sistem Pendukung Keputusan
 * Standalone file Ã¢â‚¬â€ all code self-contained
 */

const METHODS = {
  topsis: { id: 'topsis', name: 'TOPSIS', fullName: 'Technique for Order of Preference by Similarity to Ideal Solution', desc: 'Tentukan jumlah alternatif dan kriteria untuk memulai perhitungan TOPSIS.', btnText: 'Hitung TOPSIS', useAHP: false },
};


// ===== CURRENT METHOD =====
// Each HTML page sets window.METHOD_OVERRIDE before loading app.js
// Fallback to URL param for backwards compatibility
// Standalone: this file only contains its own method
var currentMethodId = window.METHOD_OVERRIDE ||
  new URLSearchParams(window.location.search).get('method') || 'topsis';
const METHOD = METHODS[currentMethodId] || METHODS[Object.keys(METHODS)[0]];

// ===== AI API CONFIG =====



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

function detectType(name) {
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
  // 1. Validasi / kumpulkan data dari langkah saat ini SEBELUM melakukan transisi visual
  if (targetStep === 2) {
    const na = parseInt(document.getElementById('num-alternatives').value);
    const nc = parseInt(document.getElementById('num-criteria').value);
    if (na < 2 || nc < 2) {
      alert('Jumlah alternatif dan kriteria minimal harus 2.');
      return;
    }
    state.numAlt = na;
    state.numCrit = nc;
  }

  if (targetStep === 3) {
    if (!METHOD.useAHP) {
      if (!collectCriteriaData()) return;
    }
  }

  if (targetStep === 4) {
    if (!METHOD.useAHP) {
      if (!collectMatrixData()) return;
    }
  }

  // 2. Lakukan transisi visual (modifikasi kelas UI)
  if (targetStep === 1) {
    var ahpBtnRow = document.getElementById('ahp-btn-row');
    if (ahpBtnRow) ahpBtnRow.style.display = 'none';
    var normalBtnRow = document.getElementById('normal-btn-row');
    if (normalBtnRow) normalBtnRow.style.display = 'flex';
  }

  if (targetStep === 2) {
    updateStepLabels();
    if (METHOD.useAHP) {
      // Only rebuild if step 2 was never calculated
      var alreadyCalculated = state.ahpPriorities && state.ahpPriorities.length === state.numCrit;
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
      buildMatrixTable();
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
  const minVal = parseInt(el.min) || 2;
  const maxVal = parseInt(el.max);
  if (!isNaN(maxVal)) {
    val = Math.min(maxVal, val);
  }
  val = Math.max(minVal, val);
  el.value = val;
  updateConfigPreview();
}

// ===== CONFIG PREVIEW =====
function updateConfigPreview() {
  const na = parseInt(document.getElementById('num-alternatives').value) || 0;
  const nc = parseInt(document.getElementById('num-criteria').value) || 0;
  const container = document.getElementById('preview-chips');
  let html = '';
  if (na <= 30) {
    for (let i = 1; i <= na; i++)
      html += '<span class="chip chip-alt">A' + i + '</span>';
  } else {
    for (let i = 1; i <= 15; i++)
      html += '<span class="chip chip-alt">A' + i + '</span>';
    html += '<span class="chip chip-alt">...</span>';
    for (let i = na - 4; i <= na; i++) {
      if (i > 15) html += '<span class="chip chip-alt">A' + i + '</span>';
    }
  }
  if (nc <= 30) {
    for (let j = 1; j <= nc; j++)
      html += '<span class="chip chip-crit">C' + j + '</span>';
  } else {
    for (let j = 1; j <= 15; j++)
      html += '<span class="chip chip-crit">C' + j + '</span>';
    html += '<span class="chip chip-crit">...</span>';
    for (let j = nc - 4; j <= nc; j++) {
      if (j > 15) html += '<span class="chip chip-crit">C' + j + '</span>';
    }
  }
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
    debounceTimer = setTimeout(function () {
      try {
        var detected = detectType(name);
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
      '<td class="rank-score">' +
      item.score +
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
 * SPK Calculator Ã¢â‚¬â€ methods/topsis.js
 * Metode: TOPSIS (Technique for Order of Preference by Similarity to Ideal Solution)
 * -------------------------------------------
 * Bergantung pada (dari app.js):
 *   - state, getCommonData(), getColMaxMin()
 *   - R4(), R3(), fmt(), fmt3(), escapeHtml()
 *   - renderBanner(), renderOriginalMatrix(), renderNormMatrix(), renderGenericTable(), renderRanking()
 *   - ICON_PLUS, ICON_CALC
 */

function calculateTOPSIS() {
  var d = getCommonData(), na = d.na, nc = d.nc, crit = d.crit, mat = d.mat;
  var mm = getColMaxMin(mat, nc), colMax = mm.colMax, colMin = mm.colMin;

  // Step 1: Normalisasi - hitung akar kuadrat per kolom kriteria
  var sqrtSumSq = [];
  for (var j = 0; j < nc; j++) {
    var ss = 0;
    for (var i = 0; i < na; i++) ss += mat[i][j] * mat[i][j];
    sqrtSumSq[j] = Math.sqrt(ss);
  }

  // Step 2: Hitung r (normalisasi vektor)
  var R = [];
  for (var i = 0; i < na; i++) {
    R[i] = [];
    for (var j = 0; j < nc; j++)
      R[i][j] = sqrtSumSq[j] !== 0 ? mat[i][j] / sqrtSumSq[j] : 0;
  }

  // Step 3: Hitung y (normalisasi terbobot)
  var Y = [];
  for (var i = 0; i < na; i++) {
    Y[i] = [];
    for (var j = 0; j < nc; j++) Y[i][j] = R[i][j] * crit[j].weight;
  }

  // Step 4: Ideal positif dan negatif
  var Aplus = [], Aminus = [];
  for (var j = 0; j < nc; j++) {
    var col = [];
    for (var i = 0; i < na; i++) col.push(Y[i][j]);
    if (crit[j].type === 'benefit') {
      Aplus[j] = Math.max.apply(null, col);
      Aminus[j] = Math.min.apply(null, col);
    } else {
      Aplus[j] = Math.min.apply(null, col);
      Aminus[j] = Math.max.apply(null, col);
    }
  }

  // Step 5: Jarak D+ dan D-
  var Dplus = [], Dminus = [];
  var DplusDetail = [], DminusDetail = [];
  for (var i = 0; i < na; i++) {
    var sp = 0, sm = 0;
    DplusDetail[i] = []; DminusDetail[i] = [];
    for (var j = 0; j < nc; j++) {
      var dpVal = Math.pow(Y[i][j] - Aplus[j], 2);
      var dmVal = Math.pow(Y[i][j] - Aminus[j], 2);
      DplusDetail[i][j] = dpVal;
      DminusDetail[i][j] = dmVal;
      sp += dpVal; sm += dmVal;
    }
    Dplus[i] = Math.sqrt(sp);
    Dminus[i] = Math.sqrt(sm);
  }

  // Step 6: Kedekatan relatif
  var CV = [];
  for (var i = 0; i < na; i++)
    CV[i] = (Dplus[i] + Dminus[i]) !== 0 ? Dminus[i] / (Dplus[i] + Dminus[i]) : 0;

  var ranked = CV.map(function(c, i) {
    return { alt: 'A' + (i + 1), score: c };
  }).sort(function(a, b) { return b.score - a.score; });

  // Save calculation to localStorage for AI context
  try {
    var lastCalc = {
      na: na,
      nc: nc,
      crit: crit.map(function(c) { return { label: c.label, type: c.type, weight: c.weight }; }),
      mat: mat,
      sqrtSumSq: sqrtSumSq,
      R: R,
      Y: Y,
      Aplus: Aplus,
      Aminus: Aminus,
      Dplus: Dplus,
      Dminus: Dminus,
      DplusDetail: DplusDetail,
      DminusDetail: DminusDetail,
      CV: CV,
      ranked: ranked
    };
    localStorage.setItem('topsis_last_calculation', JSON.stringify(lastCalc));
  } catch(e) {
    console.warn('Gagal menyimpan kalkulasi ke localStorage:', e);
  }

  // ============ RENDER HTML ============
  var html = renderBanner(ranked[0], 'TOPSIS', 'Kedekatan relatif (V) tertinggi');
  html += renderOriginalMatrix(mat, crit, colMax, colMin);

  // --- Langkah 2: Normalisasi Pembagi ---
  var normHtml = '<div class="result-section"><div class="result-card">' +
    '<div class="result-title">' + ICON_CHART + ' Langkah 2 \u2014 Normalisasi (Pembagi per Kriteria)</div>' +
    '<div style="padding:0.5rem 0;">';
  for (var j = 0; j < nc; j++) {
    var parts = [];
    for (var i = 0; i < na; i++) parts.push(mat[i][j] + '\u00B2');
    var sqParts = [];
    for (var i = 0; i < na; i++) {
      sqParts.push(Number(mat[i][j] * mat[i][j]).toLocaleString('id-ID'));
    }
    var sumSqRaw = mat.reduce(function(acc, row) { return acc + (row[j] * row[j]); }, 0);
    var sumSq = Number(sumSqRaw).toLocaleString('id-ID');
    normHtml += '<div class="calc-step-text" style="margin-bottom:0.75rem;padding:0.6rem 0.8rem;background:rgba(255,255,255,0.03);border-radius:8px;border-left:3px solid var(--cyan); word-break:break-word;">' +
      '<strong style="color:var(--cyan)">' + crit[j].label + '</strong> = \u221A(' + parts.join(' + ') + ')' +
      ' = \u221A(' + sqParts.join(' + ') + ')' +
      ' = \u221A(' + sumSq + ')' +
      ' = <strong style="color:var(--green-light)">' + sqrtSumSq[j].toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '</strong></div>';
  }
  normHtml += '</div></div></div>';
  html += normHtml;

  // --- Langkah 3: Hitung r per alternatif ---
  var rHtml = '<div class="result-section"><div class="result-card">' +
    '<div class="result-title">' + ICON_CHART + ' Langkah 3 \u2014 Matriks Normalisasi (r)</div>' +
    '<p style="font-size:0.8rem;color:var(--text-secondary);margin-bottom:0.5rem">Rumus: <code style="background:rgba(255,255,255,0.06);padding:0.2rem 0.5rem;border-radius:4px;font-family:var(--font-mono)">r<sub>ij</sub> = x<sub>ij</sub> / \u221A(\u03A3 x<sub>kj</sub>\u00B2)</code></p>' +
    '<div style="padding:0.25rem 0;">';
  for (var i = 0; i < na; i++) {
    rHtml += '<div class="calc-step-text" style="margin-bottom:0.75rem;padding:0.6rem 0.8rem;background:rgba(255,255,255,0.03);border-radius:8px;border-left:3px solid var(--amber); word-break:break-word;">' +
      '<strong style="color:var(--amber)">A' + (i+1) + '</strong><br/>';
    for (var j = 0; j < nc; j++) {
      rHtml += '<span style="margin-left:1rem">r<sub>' + (i+1) + '' + (j+1) + '</sub> = ' +
        mat[i][j] + ' / ' + sqrtSumSq[j].toFixed(2) + ' = <strong style="color:var(--cyan)">' + R[i][j].toFixed(4) + '</strong></span><br/>';
    }
    rHtml += '</div>';
  }
  var rThs = '<tr><th>Alternatif</th>';
  for (var j = 0; j < nc; j++) rThs += '<th>' + crit[j].label + ' <span class="type-badge ' + crit[j].type + '" style="font-size:0.6rem">' + crit[j].type + '</span></th>';
  rThs += '</tr>';
  var rTrs = '';
  for (var i = 0; i < na; i++) {
    rTrs += '<tr><td><span class="label-alt">A' + (i+1) + '</span></td>';
    for (var j = 0; j < nc; j++) rTrs += '<td><span class="norm-value">' + R[i][j].toFixed(4) + '</span></td>';
    rTrs += '</tr>';
  }
  rHtml += '</div><div class="table-scroll-wrapper"><table class="norm-table"><thead>' + rThs + '</thead><tbody>' + rTrs + '</tbody></table></div></div></div>';
  html += rHtml;

  // --- Langkah 4: Hitung y per alternatif ---
  var yHtml = '<div class="result-section"><div class="result-card">' +
    '<div class="result-title">' + ICON_CHART + ' Langkah 4 \u2014 Matriks Normalisasi Terbobot (y)</div>' +
    '<p style="font-size:0.8rem;color:var(--text-secondary);margin-bottom:0.5rem">Rumus: <code style="background:rgba(255,255,255,0.06);padding:0.2rem 0.5rem;border-radius:4px;font-family:var(--font-mono)">y<sub>ij</sub> = w<sub>j</sub> \u00D7 r<sub>ij</sub></code></p>' +
    '<div style="padding:0.25rem 0;">';
  for (var i = 0; i < na; i++) {
    yHtml += '<div class="calc-step-text" style="margin-bottom:0.75rem;padding:0.6rem 0.8rem;background:rgba(255,255,255,0.03);border-radius:8px;border-left:3px solid var(--green); word-break:break-word;">' +
      '<strong style="color:var(--green)">A' + (i+1) + '</strong><br/>';
    for (var j = 0; j < nc; j++) {
      yHtml += '<span style="margin-left:1rem">y<sub>' + (i+1) + '' + (j+1) + '</sub> = ' +
        R[i][j].toFixed(4) + ' \u00D7 (' + crit[j].weight + ') = <strong style="color:var(--cyan)">' + Y[i][j].toFixed(4) + '</strong></span><br/>';
    }
    yHtml += '</div>';
  }
  var yThs = '<tr><th>Alternatif</th>';
  for (var j = 0; j < nc; j++) yThs += '<th>' + crit[j].label + '</th>';
  yThs += '</tr>';
  var yTrs = '';
  for (var i = 0; i < na; i++) {
    yTrs += '<tr><td><span class="label-alt">A' + (i+1) + '</span></td>';
    for (var j = 0; j < nc; j++) yTrs += '<td><span class="norm-value">' + Y[i][j].toFixed(4) + '</span></td>';
    yTrs += '</tr>';
  }
  yHtml += '</div><div class="table-scroll-wrapper"><table class="norm-table"><thead>' + yThs + '</thead><tbody>' + yTrs + '</tbody></table></div></div></div>';
  html += yHtml;

  // --- Langkah 5: Ideal Positif & Negatif ---
  var idealHtml = '<div class="result-section"><div class="result-card">' +
    '<div class="result-title">' + ICON_PLUS + ' Langkah 5 \u2014 Tentukan Ideal Positif dan Negatif</div>' +
    '<p style="font-size:0.8rem;color:var(--text-secondary);margin-bottom:0.5rem">' +
    'Untuk <strong>BENEFIT</strong>: Ideal Positif = Maks, Ideal Negatif = Min<br/>' +
    'Untuk <strong>COST</strong>: Ideal Positif = Min, Ideal Negatif = Maks</p>' +
    '<div style="padding:0.25rem 0;">';
  for (var j = 0; j < nc; j++) {
    var yVals = [];
    for (var i = 0; i < na; i++) yVals.push(Y[i][j].toFixed(4));
    idealHtml += '<div class="calc-step-text" style="margin-bottom:0.5rem;padding:0.5rem 0.8rem;background:rgba(255,255,255,0.03);border-radius:8px;border-left:3px solid ' + (crit[j].type === 'benefit' ? 'var(--green)' : 'var(--red)') + '; word-break:break-word;">' +
      '<strong style="color:' + (crit[j].type === 'benefit' ? 'var(--green-light)' : 'var(--red)') + '">' + crit[j].label + ' (' + crit[j].type.toUpperCase() + ')</strong> = ' + yVals.join(' , ') +
      ' &rarr; Positif = <strong style="color:var(--green-light)">' + Aplus[j].toFixed(4) + '</strong>' +
      ' , Negatif = <strong style="color:var(--red)">' + Aminus[j].toFixed(4) + '</strong></div>';
  }
  var apVals = [], amVals = [], apLabels = [], amLabels = [];
  for (var j = 0; j < nc; j++) {
    apVals.push(Aplus[j].toFixed(4)); amVals.push(Aminus[j].toFixed(4));
    apLabels.push('y' + (j+1) + '\u207A'); amLabels.push('y' + (j+1) + '\u207B');
  }
  idealHtml += '<div class="calc-step-text" style="margin-top:0.75rem;padding:0.6rem 0.8rem;background:rgba(52,211,153,0.08);border-radius:8px; word-break:break-word;">' +
    '<strong style="color:var(--green-light)">Ideal Positif</strong> = ' + apVals.join(' , ') + '<br/>' +
    '<span style="color:var(--text-muted);font-size:0.8rem">' + apLabels.join(' , ') + '</span></div>' +
    '<div class="calc-step-text" style="margin-top:0.5rem;padding:0.6rem 0.8rem;background:rgba(239,68,68,0.08);border-radius:8px; word-break:break-word;">' +
    '<strong style="color:var(--red)">Ideal Negatif</strong> = ' + amVals.join(' , ') + '<br/>' +
    '<span style="color:var(--text-muted);font-size:0.8rem">' + amLabels.join(' , ') + '</span></div>';
  idealHtml += '</div></div></div>';
  html += idealHtml;

  // --- Langkah 6: Rumus & Perhitungan D+ dan D- ---
  var dHtml = '<div class="result-section"><div class="result-card">' +
    '<div class="result-title">' + ICON_CALC + ' Langkah 6 \u2014 Jarak Solusi Ideal (D\u207A dan D\u207B)</div>';
  var rumusParts = [], rumusPartsM = [];
  for (var j = 0; j < nc; j++) {
    rumusParts.push('(y<sub>i' + (j+1) + '</sub> - y<sub>' + (j+1) + '</sub>\u207A)\u00B2');
    rumusPartsM.push('(y<sub>i' + (j+1) + '</sub> - y<sub>' + (j+1) + '</sub>\u207B)\u00B2');
  }
  dHtml += '<div style="margin-bottom:1rem;padding:0.6rem 0.8rem;background:rgba(255,255,255,0.04);border-radius:8px; word-break:break-word;">' +
    '<strong>Rumus:</strong><br/>' +
    '<code style="font-family:var(--font-mono);font-size:0.82rem">D<sub>i</sub>\u207A = \u221A[ ' + rumusParts.join(' + ') + ' ]</code><br/>' +
    '<code style="font-family:var(--font-mono);font-size:0.82rem">D<sub>i</sub>\u207B = \u221A[ ' + rumusPartsM.join(' + ') + ' ]</code></div>';
  for (var i = 0; i < na; i++) {
    var dpParts1 = [], dpParts2 = [], dpSum = 0;
    for (var j = 0; j < nc; j++) {
      dpParts1.push('(' + Y[i][j].toFixed(4) + ' - ' + Aplus[j].toFixed(4) + ')\u00B2');
      dpParts2.push(DplusDetail[i][j].toFixed(8));
      dpSum += DplusDetail[i][j];
    }
    dHtml += '<div class="calc-step-text" style="margin-bottom:0.5rem;padding:0.6rem 0.8rem;background:rgba(52,211,153,0.05);border-radius:8px;border-left:3px solid var(--green); word-break:break-word;">' +
      '<strong style="color:var(--green-light)">D' + (i+1) + '\u207A</strong> = \u221A[ ' + dpParts1.join(' + ') + ' ]<br/>' +
      '<span style="margin-left:2.5rem">= \u221A[ ' + dpParts2.join(' + ') + ' ]</span><br/>' +
      '<span style="margin-left:2.5rem">= \u221A(' + dpSum.toFixed(8) + ')</span><br/>' +
      '<span style="margin-left:2.5rem">= <strong style="color:var(--cyan)">' + Dplus[i].toFixed(4) + '</strong></span></div>';
    var dmParts1 = [], dmParts2 = [], dmSum = 0;
    for (var j = 0; j < nc; j++) {
      dmParts1.push('(' + Y[i][j].toFixed(4) + ' - ' + Aminus[j].toFixed(4) + ')\u00B2');
      dmParts2.push(DminusDetail[i][j].toFixed(8));
      dmSum += DminusDetail[i][j];
    }
    dHtml += '<div class="calc-step-text" style="margin-bottom:0.75rem;padding:0.6rem 0.8rem;background:rgba(239,68,68,0.05);border-radius:8px;border-left:3px solid var(--red); word-break:break-word;">' +
      '<strong style="color:var(--red)">D' + (i+1) + '\u207B</strong> = \u221A[ ' + dmParts1.join(' + ') + ' ]<br/>' +
      '<span style="margin-left:2.5rem">= \u221A[ ' + dmParts2.join(' + ') + ' ]</span><br/>' +
      '<span style="margin-left:2.5rem">= \u221A(' + dmSum.toFixed(8) + ')</span><br/>' +
      '<span style="margin-left:2.5rem">= <strong style="color:var(--cyan)">' + Dminus[i].toFixed(4) + '</strong></span></div>';
  }
  dHtml += '</div></div>';
  html += dHtml;

  // --- Langkah 7: Kedekatan Relatif (V) ---
  var vHtml = '<div class="result-section"><div class="result-card">' +
    '<div class="result-title">' + ICON_CALC + ' Langkah 7 \u2014 Kedekatan Relatif (V)</div>' +
    '<p style="font-size:0.8rem;color:var(--text-secondary);margin-bottom:0.5rem">Rumus: <code style="background:rgba(255,255,255,0.06);padding:0.2rem 0.5rem;border-radius:4px;font-family:var(--font-mono)">V<sub>i</sub> = D<sub>i</sub>\u207B / (D<sub>i</sub>\u207B + D<sub>i</sub>\u207A)</code></p>' +
    '<div style="padding:0.25rem 0;">';
  for (var i = 0; i < na; i++) {
    var total = Dminus[i] + Dplus[i];
    vHtml += '<div class="calc-step-text" style="margin-bottom:0.5rem;padding:0.5rem 0.8rem;background:rgba(255,255,255,0.03);border-radius:8px;border-left:3px solid var(--cyan); word-break:break-word;">' +
      '<strong style="color:var(--cyan)">V' + (i+1) + '</strong> = ' + Dminus[i].toFixed(4) + ' / (' + Dminus[i].toFixed(4) + ' + ' + Dplus[i].toFixed(4) + ')' +
      ' = ' + Dminus[i].toFixed(4) + ' / ' + total.toFixed(4) +
      ' = <strong style="color:var(--green-light)">' + CV[i].toFixed(4) + '</strong></div>';
  }
  vHtml += '</div>';
  var vRows = '';
  for (var i = 0; i < na; i++) {
    vRows += '<tr><td><span class="label-alt">A' + (i+1) + '</span></td>' +
      '<td>' + Dplus[i].toFixed(4) + '</td>' +
      '<td>' + Dminus[i].toFixed(4) + '</td>' +
      '<td class="norm-value" style="color:var(--green-light);font-weight:700">' + CV[i].toFixed(4) + '</td></tr>';
  }
  vHtml += '<div class="table-scroll-wrapper"><table class="norm-table"><thead><tr><th>Alternatif</th><th>D\u207A</th><th>D\u207B</th><th>V (Kedekatan)</th></tr></thead><tbody>' + vRows + '</tbody></table></div></div></div>';
  html += vHtml;

  // --- Ranking ---
  html += renderRanking(ranked, 'TOPSIS');
  document.getElementById('results-table-container').innerHTML = html;
}

// No method-specific parameters
window.setupMethodParamsOverride = null;
