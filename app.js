/**
 * SPK Calculator — app.js
 * Sistem Pendukung Keputusan | Multi-Metode
 * -------------------------------------------
 * Metode: SAW, WP, AHP, TOPSIS, MOORA, VIKOR,
 *         PROMETHEE, ELECTRE, WASPAS, SMART
 */

// ===== METHOD REGISTRY =====
const METHODS = {
  saw: {
    id: 'saw',
    name: 'SAW',
    fullName: 'Simple Additive Weighting',
    desc: 'Tentukan jumlah alternatif dan kriteria untuk memulai perhitungan SAW.',
    btnText: 'Hitung SAW',
    useAHP: false,
  },
  wp: {
    id: 'wp',
    name: 'WP',
    fullName: 'Weighted Product',
    desc: 'Tentukan jumlah alternatif dan kriteria untuk memulai perhitungan WP.',
    btnText: 'Hitung WP',
    useAHP: false,
  },
  ahp: {
    id: 'ahp',
    name: 'AHP',
    fullName: 'Analytical Hierarchy Process',
    desc: 'Tentukan jumlah alternatif dan kriteria untuk memulai perhitungan AHP.',
    btnText: 'Hitung AHP',
    useAHP: true,
  },
  topsis: {
    id: 'topsis',
    name: 'TOPSIS',
    fullName:
      'Technique for Order of Preference by Similarity to Ideal Solution',
    desc: 'Tentukan jumlah alternatif dan kriteria untuk memulai perhitungan TOPSIS.',
    btnText: 'Hitung TOPSIS',
    useAHP: false,
  },
  moora: {
    id: 'moora',
    name: 'MOORA',
    fullName: 'Multi-Objective Optimization on the Basis of Ratio Analysis',
    desc: 'Tentukan jumlah alternatif dan kriteria untuk memulai perhitungan MOORA.',
    btnText: 'Hitung MOORA',
    useAHP: false,
  },
  vikor: {
    id: 'vikor',
    name: 'VIKOR',
    fullName: 'VIsekriterijumsko KOmpromisno Rangiranje',
    desc: 'Tentukan jumlah alternatif dan kriteria untuk memulai perhitungan VIKOR.',
    btnText: 'Hitung VIKOR',
    useAHP: false,
  },
  promethee: {
    id: 'promethee',
    name: 'PROMETHEE',
    fullName:
      'Preference Ranking Organization Method for Enrichment Evaluation',
    desc: 'Tentukan jumlah alternatif dan kriteria untuk memulai perhitungan PROMETHEE.',
    btnText: 'Hitung PROMETHEE',
    useAHP: false,
  },
  electre: {
    id: 'electre',
    name: 'ELECTRE',
    fullName: 'Elimination Et Choix Traduisant la Realité',
    desc: 'Tentukan jumlah alternatif dan kriteria untuk memulai perhitungan ELECTRE.',
    btnText: 'Hitung ELECTRE',
    useAHP: false,
  },
  waspas: {
    id: 'waspas',
    name: 'WASPAS',
    fullName: 'Weighted Aggregated Sum Product Assessment',
    desc: 'Tentukan jumlah alternatif dan kriteria untuk memulai perhitungan WASPAS.',
    btnText: 'Hitung WASPAS',
    useAHP: false,
  },
  smart: {
    id: 'smart',
    name: 'SMART',
    fullName: 'Simple Multi-Attribute Rating Technique',
    desc: 'Tentukan jumlah alternatif dan kriteria untuk memulai perhitungan SMART.',
    btnText: 'Hitung SMART',
    useAHP: false,
  },
};

// ===== CURRENT METHOD =====
const currentMethodId =
  new URLSearchParams(window.location.search).get('method') || 'saw';
const METHOD = METHODS[currentMethodId] || METHODS.saw;

// ===== GEMINI API CONFIG =====
const GEMINI_API_KEY = 'AIzaSyCAGsLjlxhHMmXMoST_7GEbIxx3W5uPeqc';
const GEMINI_API_URL =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent';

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
  ahpSubKriteriaRanges: [], // For AHP with ranges
  ahpSubKriteriaData: [], // Alternative data for AHP with ranges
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
  return val;
}

function R3(val) {
  if (state.precisionMode === 'manual')
    return Math.floor(val * 1000 + 1e-8) / 1000;
  return val;
}

function fmt(val) {
  return val.toFixed(4);
}

function fmt3(val) {
  var s = val.toFixed(3);
  // Hapus trailing zero setelah desimal: 2.3890 → 2.389, 2.500 → 2.5
  s = s.replace(/(\.\d*?)0+$/, '$1');
  // Hapus titik desimal jika tidak ada angka setelahnya: 2. → 2
  s = s.replace(/\.$/, '');
  return s;
}

// ===== PRECISION MODE =====
function setPrecision(mode) {
  state.precisionMode = mode;
  document.getElementById('prec-manual').className =
    'type-btn' + (mode === 'manual' ? ' active-benefit' : '');
  document.getElementById('prec-max').className =
    'type-btn' + (mode === 'max' ? ' active-benefit' : '');
}

function setPrometheeType(type) {
  state.prometheeType = type;
  document.getElementById('prom-usual').className =
    'type-btn' + (type === 'usual' ? ' active-benefit' : '');
  document.getElementById('prom-vshape').className =
    'type-btn' + (type === 'vshape' ? ' active-benefit' : '');
}

// ===== GEMINI API DETECTION =====
async function detectTypeWithGemini(name) {
  const cacheKey = name.toLowerCase().trim();
  if (typeDetectionCache[cacheKey]) return typeDetectionCache[cacheKey];

  try {
    const prompt = `Kamu adalah ahli dalam Sistem Pendukung Keputusan.
Tugas: Tentukan apakah kriteria berikut adalah "cost" atau "benefit".
Definisi:
- COST: Kriteria yang nilainya lebih kecil lebih baik (misal: harga, biaya, jarak, waktu, risiko)
- BENEFIT: Kriteria yang nilainya lebih besar lebih baik (misal: kualitas, kecepatan, kepuasan, keamanan)
Nama kriteria: "${name}"
Jawab HANYA dengan satu kata: "cost" atau "benefit". Jangan ada penjelasan lain.`;

    const response = await fetch(`${GEMINI_API_URL}?key=${GEMINI_API_KEY}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.1, maxOutputTokens: 10 },
      }),
    });

    if (!response.ok) throw new Error(`API Error: ${response.status}`);
    const data = await response.json();
    const resultText =
      data.candidates?.[0]?.content?.parts?.[0]?.text?.toLowerCase().trim() ||
      '';
    let detectedType = resultText.includes('cost') ? 'cost' : 'benefit';
    typeDetectionCache[cacheKey] = detectedType;
    return detectedType;
  } catch (error) {
    console.warn('Gemini API error, using fallback:', error.message);
    return detectTypeFallback(name);
  }
}

function detectTypeFallback(name) {
  const lower = name.toLowerCase();
  const costKeywords = [
    'harga',
    'biaya',
    'jarak',
    'waktu',
    'pengeluaran',
    'ongkos',
    'tarif',
    'kerusakan',
    'rugi',
    'kerugian',
    'hutang',
    'kredit',
    'cacat',
    'risiko',
    'resiko',
    'susut',
    'penyusutan',
    'kriminalitas',
    'macet',
    'kemacetan',
    'bunga',
    'pajak',
    'denda',
    'kekurangan',
    'keluhan',
    'komplain',
    'keterlambatan',
    'lambat',
    'cicilan',
  ];
  const benefitKeywords = [
    'kualitas',
    'kapasitas',
    'layanan',
    'stok',
    'nilai',
    'skor',
    'performa',
    'rating',
    'kecepatan',
    'kepuasan',
    'laba',
    'keuntungan',
    'untung',
    'pendapatan',
    'penghasilan',
    'gaji',
    'fasilitas',
    'pengalaman',
    'garansi',
    'prestasi',
    'keamanan',
    'kenyamanan',
    'omset',
    'omzet',
    'keindahan',
    'estetika',
    'ketahanan',
    'awet',
    'akreditasi',
    'kesehatan',
    'reputasi',
    'kepercayaan',
    'bonus',
    'diskon',
    'potongan',
  ];
  if (costKeywords.some((k) => lower.includes(k))) return 'cost';
  if (benefitKeywords.some((k) => lower.includes(k))) return 'benefit';
  return 'benefit';
}

// ===== STEP NAVIGATION =====
function updateStepLabels() {
  // Update step labels based on method
  if (METHOD.useAHP) {
    // For AHP: Only 4 steps (skip matrix decision)
    document.getElementById('step-label-1').textContent = 'Konfigurasi';
    document.getElementById('step-label-2').textContent = 'Perbandingan Berpasangan';
    document.getElementById('step-label-3').textContent = 'Matriks SubKriteria';
    document.getElementById('step-label-4').textContent = 'Data & Hasil';
    // Hide step 5 for AHP (only 4 steps total)
    setTimeout(function () {
      var el3 = document.getElementById('step-indicator-3');
      var el4 = document.getElementById('step-indicator-4');
      var el5 = document.getElementById('step-indicator-5');
      var line2 = document.getElementById('step-line-2');
      var line3 = document.getElementById('step-line-3');
      var line4 = document.getElementById('step-line-4');
      
      if (el3) el3.style.display = '';
      if (el4) el4.style.display = '';
      if (el5) el5.style.display = 'none';
      if (line2) line2.style.display = '';
      if (line3) line3.style.display = '';
      if (line4) line4.style.display = 'none';
    }, 100);
  } else {
    document.getElementById('step-label-1').textContent = 'Konfigurasi';
    document.getElementById('step-label-2').textContent = 'Kriteria & Bobot';
    document.getElementById('step-label-3').textContent = 'Matriks Nilai';
    document.getElementById('step-label-4').textContent = 'Hasil';
    document.getElementById('step-indicator-3').style.display = '';
    document.getElementById('step-indicator-4').style.display = '';
    document.getElementById('step-indicator-5').style.display = 'none';
    document.getElementById('step-line-2').style.display = '';
    document.getElementById('step-line-3').style.display = '';
    document.getElementById('step-line-4').style.display = 'none';
  }
}

function goToStep(targetStep) {
  if (targetStep === 1) {
    // Reset AHP buttons when going back to step 1
    document.getElementById('ahp-btn-row').style.display = 'none';
    document.getElementById('normal-btn-row').style.display = 'flex';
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
    if (METHOD.useAHP) buildAHPStep2();
    else buildCriteriaTable();
  }

  if (targetStep === 3) {
    // For AHP, skip matrix and go directly to SubKriteria ranges
    if (METHOD.useAHP) {
      // Just render the panel, don't call goToAHPSubKriteriaStep to avoid infinite loop
      if (!state.ahpSubKriteriaRanges || state.ahpSubKriteriaRanges.length === 0) {
        // Initialize ranges with default priorities using ACTUAL AHP priorities
        state.ahpSubKriteriaRanges = [];
        for (var j = 0; j < state.numCrit; j++) {
          state.ahpSubKriteriaRanges.push({
            name: state.criteria[j].name,
            priority: state.ahpPriorities[j],
            ranges: [
              { condition: '', priority: 1 },
              { condition: '', priority: 0.466 },
              { condition: '', priority: 0.263 },
              { condition: '', priority: 0.093 }
            ]
          });
        }
        renderSubKriteriaRanges();
        renderAlternativesInput();
      }
    } else {
      // For other methods, collect criteria and build matrix
      if (!collectCriteriaData()) return;
      buildMatrixTable();
    }
  }

  if (targetStep === 4) {
    if (METHOD.useAHP) {
      // For AHP step 4 = Data & Hasil
      // Nothing to collect, just show panel
    } else {
      if (!collectMatrixData()) return;
    }
  }

  // For AHP, only 4 steps (skip matrix)
  const maxSteps = METHOD.useAHP ? 4 : 4;
  
  // Update step indicators and panels
  for (let s = 1; s <= maxSteps; s++) {
    const el = document.getElementById('step-indicator-' + s);
    const panel = document.getElementById('step-' + s);
    if (!el || !panel) continue;
    
    el.classList.remove('active', 'completed');
    panel.classList.remove('active');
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

  // Show normal criteria, hide AHP
  document.getElementById('criteria-section').style.display = '';
  var ahpSec = document.getElementById('ahp-section');
  if (ahpSec) ahpSec.style.display = 'none';

  // Show normal buttons, hide AHP buttons
  document.getElementById('ahp-btn-row').style.display = 'none';
  document.getElementById('normal-btn-row').style.display = 'flex';

  updateWeightValidator();
}

function onCritNameChange(j) {
  var name = document.getElementById('crit-name-' + j).value.trim();
  state.criteria[j].name = name;
  if (name) {
    var costBtn = document.getElementById('type-cost-' + j);
    var benefitBtn = document.getElementById('type-benefit-' + j);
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
function calculate() {
  // For AHP method, go to SubKriteria step instead of showing results
  if (METHOD.id === 'ahp') {
    goToAHPSubKriteriaStep();
    return;
  }
  
  // For other methods
  if (!collectMatrixData()) return;
  
  var fn = {
    saw: calculateSAW,
    wp: calculateWP,
    topsis: calculateTOPSIS,
    moora: calculateMOORA,
    vikor: calculateVIKOR,
    promethee: calculatePROMETHEE,
    electre: calculateELECTRE,
    waspas: calculateWASPAS,
    smart: calculateSMART,
  };
  (fn[METHOD.id] || calculateSAW)();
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
    if (pct < 5) pct = 5;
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

// =============================================================
//   SAW — Simple Additive Weighting
// =============================================================
function calculateSAW() {
  var d = getCommonData(),
    na = d.na,
    nc = d.nc,
    crit = d.crit,
    mat = d.mat;
  var mm = getColMaxMin(mat, nc),
    colMax = mm.colMax,
    colMin = mm.colMin;

  // Normalize
  var R = [];
  for (var i = 0; i < na; i++) {
    R[i] = [];
    for (var j = 0; j < nc; j++) {
      var x = mat[i][j];
      if (crit[j].type === 'benefit')
        R[i][j] = colMax[j] !== 0 ? R4(x / colMax[j]) : 0;
      else R[i][j] = x !== 0 ? R4(colMin[j] / x) : 0;
    }
  }

  // Weighted sum
  var V = [];
  for (var i = 0; i < na; i++) {
    var sum = 0;
    for (var j = 0; j < nc; j++) sum += R4(R[i][j] * crit[j].weight);
    V[i] = R3(sum);
  }

  var ranked = V.map(function (v, i) {
    return { alt: 'A' + (i + 1), score: v };
  }).sort(function (a, b) {
    return b.score - a.score;
  });

  // Render
  var html = renderBanner(ranked[0], 'SAW', 'Skor SAW tertinggi');
  html += renderOriginalMatrix(mat, crit, colMax, colMin);
  html += renderNormMatrix(
    R,
    crit,
    'Langkah 2 \u2014 Matriks Normalisasi (R)',
    'Benefit \u2192 r = x / max(x) &nbsp;|&nbsp; Cost \u2192 r = min(x) / x',
  );

  // Calc log
  var logEntries = '';
  for (var i = 0; i < na; i++) {
    var parts = '',
      partSum = '';
    for (var j = 0; j < nc; j++) {
      if (j > 0) {
        parts += '&nbsp;<span class="op-plus">+</span>&nbsp;';
        partSum += '&nbsp;<span class="op-plus">+</span>&nbsp;';
      }
      parts +=
        '<span class="val-r">' +
        fmt(R[i][j]) +
        '</span>&nbsp;\u00D7&nbsp;<span class="val-w">' +
        fmt(crit[j].weight) +
        '</span>&nbsp;<span style="color:var(--text-muted);font-size:0.7rem">(' +
        escapeHtml(crit[j].label) +
        ')</span>';
      partSum += fmt(R4(R[i][j] * crit[j].weight));
    }
    logEntries +=
      '<div class="log-entry"><div class="log-alt">Alternatif A' +
      (i + 1) +
      '</div>' +
      '<div class="log-formula">V<sub>A' +
      (i + 1) +
      '</sub> = ' +
      parts +
      '</div>' +
      '<div class="log-formula" style="margin-top:0.4rem;color:var(--text-muted)">&nbsp;&nbsp;= ' +
      partSum +
      '</div>' +
      '<div class="log-result">&nbsp;&nbsp;<span class="op-eq">= ' +
      fmt(V[i]) +
      '</span></div></div>';
  }

  html +=
    '<div class="result-section"><div class="result-card">' +
    '<div class="result-title">' +
    ICON_CALC +
    ' Langkah 3 \u2014 Log Detail Perhitungan (V)</div>' +
    '<p style="font-size:0.8rem;color:var(--text-secondary);margin-bottom:1rem;">Rumus: <code style="background:rgba(255,255,255,0.06);padding:0.2rem 0.5rem;border-radius:4px;font-family:var(--font-mono)">V<sub>i</sub> = \u03A3 (r<sub>ij</sub> \u00D7 w<sub>j</sub>)</code></p>' +
    '<div class="calc-log">' +
    logEntries +
    '</div></div></div>';

  html += renderRanking(ranked, 'SAW');
  document.getElementById('results-area').innerHTML = html;
}

// =============================================================
//   WP — Weighted Product
// =============================================================
function calculateWP() {
  var d = getCommonData(),
    na = d.na,
    nc = d.nc,
    crit = d.crit,
    mat = d.mat;
  var mm = getColMaxMin(mat, nc),
    colMax = mm.colMax,
    colMin = mm.colMin;

  // Step 1 — Matriks Keputusan (nilai awal sudah ditampilkan di renderOriginalMatrix)

  // Step 2 — Vektor S: S_i = Π (x_ij ^ w_j) untuk benefit, Π ((1/x_ij) ^ w_j) untuk cost
  var S = [];
  for (var i = 0; i < na; i++) {
    var product = 1;
    for (var j = 0; j < nc; j++) {
      var val = mat[i][j];
      // Untuk cost, balik nilai: 1/x
      if (crit[j].type === 'cost') {
        val = 1 / val;
      }
      // Pangkat dengan bobot asli (tidak dinormalisasi)
      product *= Math.pow(val, crit[j].weight);
    }
    S[i] = R4(product);
  }

  // Step 3 — Normalisasi V: V_i = S_i / ΣS
  var sumS = S.reduce(function (a, b) {
    return a + b;
  }, 0);
  var V = S.map(function (s) {
    return R4(s / sumS);
  });
  var ranked = V.map(function (v, i) {
    return { alt: 'A' + (i + 1), score: v };
  }).sort(function (a, b) {
    return b.score - a.score;
  });

  var html = renderBanner(ranked[0], 'WP', 'Skor WP tertinggi');
  html += renderOriginalMatrix(mat, crit, colMax, colMin);

  // Step 2 — Matriks dengan nilai cost yang sudah dibalik (1/x)
  var flippedMat = [];
  for (var i = 0; i < na; i++) {
    flippedMat[i] = [];
    for (var j = 0; j < nc; j++) {
      if (crit[j].type === 'cost') {
        flippedMat[i][j] = R4(1 / mat[i][j]);
      } else {
        flippedMat[i][j] = mat[i][j];
      }
    }
  }

  // Header tabel: Kriteria + bobot
  var headerRow = '<tr><th>Alternatif</th>';
  for (var j = 0; j < nc; j++) {
    headerRow +=
      '<th>' +
      crit[j].name +
      '<br><small>' +
      crit[j].type +
      '</small><br><small>w=' +
      fmt(crit[j].weight) +
      '</small></th>';
  }
  headerRow += '</tr>';

  // Baris matriks flipped
  var matRows = '';
  for (var i = 0; i < na; i++) {
    matRows += '<tr><td><span class="label-alt">A' + (i + 1) + '</span></td>';
    for (var j = 0; j < nc; j++) {
      var cellVal = flippedMat[i][j];
      var originalVal = mat[i][j];
      var displayVal =
        crit[j].type === 'cost'
          ? '<span style="color:var(--accent)">1/' +
            originalVal +
            '</span><br>' +
            fmt(cellVal)
          : fmt(cellVal);
      matRows += '<td class="norm-value">' + displayVal + '</td>';
    }
    matRows += '</tr>';
  }

  html +=
    '<div class="result-section"><div class="result-card">' +
    '<div class="result-title">' +
    ICON_TABLE +
    ' Langkah 2a \u2014 Matriks dengan Nilai Cost Dibalik</div>' +
    '<p style="font-size:0.8rem;color:var(--text-secondary);margin-bottom:1rem;">Untuk kriteria cost, nilai dibalik: <code style="background:rgba(255,255,255,0.06);padding:0.2rem 0.5rem;border-radius:4px;font-family:var(--font-mono)">x\' = 1/x</code></p>' +
    '<div class="table-scroll-wrapper"><table class="norm-table"><thead>' +
    headerRow +
    '</thead><tbody>' +
    matRows +
    '</tbody></table></div></div></div>';

  // Step 2b — Detail perhitungan S untuk setiap alternatif
  var calcRows = '';
  for (var i = 0; i < na; i++) {
    var parts = '';
    var intermediateSteps = '';
    var finalProduct = 1;

    for (var j = 0; j < nc; j++) {
      if (j > 0) parts += ' \u00D7 ';
      var val = flippedMat[i][j];
      var weight = crit[j].weight;
      var powered = Math.pow(val, weight);
      finalProduct *= powered;

      // Tampilkan (1/x)^w untuk cost, x^w untuk benefit
      if (crit[j].type === 'cost') {
        parts += '(1/' + mat[i][j] + ')<sup>' + fmt(weight) + '</sup>';
      } else {
        parts += mat[i][j] + '<sup>' + fmt(weight) + '</sup>';
      }

      // Intermediate step
      intermediateSteps +=
        '<span style="margin-right:0.5rem">' + fmt(powered) + '</span>';
    }

    calcRows +=
      '<div class="log-entry"><div class="log-alt">Alternatif A' +
      (i + 1) +
      '</div>' +
      '<div class="log-formula" style="font-size:0.85rem">' +
      parts +
      '</div>' +
      '<div class="log-formula" style="font-size:0.8rem;color:var(--text-secondary);margin:0.3rem 0">' +
      intermediateSteps +
      '</div>' +
      '<div class="log-formula">S<sub>A' +
      (i + 1) +
      '</sub> = <span class="op-eq">' +
      fmt(S[i]) +
      '</span></div></div>';
  }

  html +=
    '<div class="result-section"><div class="result-card">' +
    '<div class="result-title">' +
    ICON_CALC +
    ' Langkah 2b \u2014 Perhitungan Vektor S</div>' +
    '<p style="font-size:0.8rem;color:var(--text-secondary);margin-bottom:1rem;">Rumus: <code style="background:rgba(255,255,255,0.06);padding:0.2rem 0.5rem;border-radius:4px;font-family:var(--font-mono)">S<sub>i</sub> = \u03A0 (x<sub>ij</sub><sup>w<sub>j</sub></sup>) benefit | S<sub>i</sub> = \u03A0 ((1/x<sub>ij</sub>)<sup>w<sub>j</sub></sup>) cost</code></p>' +
    '<div class="calc-log">' +
    calcRows +
    '</div></div></div>';

  // Step 3 — Normalisasi V
  var normRows = '';
  for (var i = 0; i < na; i++) {
    normRows +=
      '<div class="log-entry"><div class="log-alt">Alternatif A' +
      (i + 1) +
      '</div>' +
      '<div class="log-formula">V<sub>A' +
      (i + 1) +
      '</sub> = ' +
      fmt(S[i]) +
      ' / ' +
      fmt(sumS) +
      ' = <span class="op-eq">' +
      fmt(V[i]) +
      '</span></div></div>';
  }

  html +=
    '<div class="result-section"><div class="result-card">' +
    '<div class="result-title">' +
    ICON_CALC +
    ' Langkah 3 \u2014 Normalisasi Vektor V</div>' +
    '<p style="font-size:0.8rem;color:var(--text-secondary);margin-bottom:1rem;">Rumus: <code style="background:rgba(255,255,255,0.06);padding:0.2rem 0.5rem;border-radius:4px;font-family:var(--font-mono)">V<sub>i</sub> = S<sub>i</sub> / \u03A3 S<sub>k</sub></code></p>' +
    '<p style="font-size:0.8rem;color:var(--text-secondary);margin-bottom:1rem;">Total \u03A3S = <strong>' +
    fmt(sumS) +
    '</strong></p>' +
    '<div class="calc-log">' +
    normRows +
    '</div></div></div>';

  html += renderRanking(ranked, 'WP');
  document.getElementById('results-area').innerHTML = html;
}

// =============================================================
//   AHP — Analytical Hierarchy Process
// =============================================================
// Random Index (RI) / Index Random Consistency dari Saaty (untuk n=1..15)
var AHP_RI = {
  1: 0,
  2: 0,
  3: 0.58,
  4: 0.9,
  5: 1.12,
  6: 1.24,
  7: 1.32,
  8: 1.41,
  9: 1.45,
  10: 1.49,
  11: 1.51,
  12: 1.48,
  13: 1.56,
  14: 1.57,
  15: 1.59,
};

// AHP Saaty Scale (1/9 to 9) with reciprocals
var AHP_SCALE = [
  [1 / 9, '1/9'],
  [1 / 8, '1/8'],
  [1 / 7, '1/7'],
  [1 / 6, '1/6'],
  [1 / 5, '1/5'],
  [1 / 4, '1/4'],
  [1 / 3, '1/3'],
  [1 / 2, '1/2'],
  [1, '1'],
  [2, '2'],
  [3, '3'],
  [4, '4'],
  [5, '5'],
  [6, '6'],
  [7, '7'],
  [8, '8'],
  [9, '9'],
];
function ahpSelectHTML(i, j) {
  var opts = '';
  for (var s = 0; s < AHP_SCALE.length; s++) {
    opts +=
      '<option value="' +
      AHP_SCALE[s][0] +
      '"' +
      (AHP_SCALE[s][0] === 1 ? ' selected' : '') +
      '>' +
      AHP_SCALE[s][1] +
      '</option>';
  }
  return (
    '<select class="form-input" id="ahp-' +
    i +
    '-' +
    j +
    '" onchange="updateAHPMatrix(' +
    i +
    ',' +
    j +
    ')" style="max-width:85px;margin:0 auto;display:block;text-align:center;padding:0.35rem;font-size:0.85rem;cursor:pointer;">' +
    opts +
    '</select>'
  );
}

function buildAHPStep2() {
  var nc = state.numCrit;
  var na = state.numAlt;
  var oldCriteria = state.criteria.slice();
  state.criteria = [];
  for (var j = 0; j < nc; j++) {
    state.criteria.push({
      label: 'K' + (j + 1),
      name: (oldCriteria[j] || {}).name || '',
      type: (oldCriteria[j] || {}).type || 'benefit',
      weight: 0,
    });
  }

  // Criteria name inputs
  var nameRows = '';
  for (var j = 0; j < nc; j++) {
    var c = state.criteria[j];
    nameRows +=
      '<tr><td><span class="label-crit">' +
      c.label +
      '</span></td>' +
      '<td><input type="text" class="form-input" id="crit-name-' +
      j +
      '" placeholder="Nama Kriteria" value="' +
      escapeHtml(c.name) +
      '" oninput="onCritNameChange(' +
      j +
      ')" autocomplete="off" /></td></tr>';
  }
  document.getElementById('ahp-criteria-names').innerHTML =
    '<label class="form-label" style="margin-bottom:0.75rem;">' +
    ICON_TABLE +
    ' Nama Kriteria</label>' +
    '<div class="table-scroll-wrapper"><table class="criteria-table"><thead><tr><th style="width:60px">ID</th><th>Nama Kriteria</th></tr></thead><tbody>' +
    nameRows +
    '</tbody></table></div>';

  // Pairwise comparison matrix
  state.ahpMatrix = [];
  for (var i = 0; i < nc; i++) {
    state.ahpMatrix[i] = [];
    for (var j = 0; j < nc; j++) state.ahpMatrix[i][j] = 1;
  }

  var pwHeader = '<tr><th></th>';
  for (var j = 0; j < nc; j++) pwHeader += '<th>K' + (j + 1) + '</th>';
  pwHeader += '</tr>';

  var pwRows = '';
  for (var i = 0; i < nc; i++) {
    pwRows += '<tr><th>K' + (i + 1) + '</th>';
    for (var j = 0; j < nc; j++) {
      if (i === j) pwRows += '<td class="ahp-diagonal">1</td>';
      else if (i < j) pwRows += '<td>' + ahpSelectHTML(i, j) + '</td>';
      else
        pwRows +=
          '<td class="ahp-reciprocal" id="ahp-r-' +
          i +
          '-' +
          j +
          '">1.0000</td>';
    }
    pwRows += '</tr>';
  }

  document.getElementById('ahp-pairwise-wrapper').innerHTML =
    '<label class="form-label" style="margin-bottom:0.75rem;">' +
    ICON_SCALE +
    ' Matriks Perbandingan Berpasangan</label>' +
    '<p style="font-size:0.75rem;color:var(--text-secondary);margin-bottom:1rem;">Skala Saaty: 1 = sama penting | 3 = sedikit lebih penting | 5 = lebih penting | 7 = sangat lebih penting | 9 = mutlak lebih penting<br/>1/3–1/9 = kebalikannya</p>' +
    '<div class="table-scroll-wrapper"><table class="ahp-pairwise-table"><thead>' +
    pwHeader +
    '</thead><tbody>' +
    pwRows +
    '</tbody></table></div>';

  document.getElementById('ahp-consistency').innerHTML = '';

  // Show AHP section, hide normal criteria section
  document.getElementById('criteria-section').style.display = 'none';
  document.getElementById('ahp-section').style.display = '';

  // Show AHP buttons, hide normal buttons
  document.getElementById('ahp-btn-row').style.display = 'flex';
  document.getElementById('normal-btn-row').style.display = 'none';
  document.getElementById('ahp-consistency').innerHTML = '';
}

window.calculateAHPStep2 = function () {
  // Validate criteria names
  var nc = state.numCrit;
  for (var j = 0; j < nc; j++) {
    var name = document.getElementById('crit-name-' + j).value.trim();
    if (!name) {
      alert('Nama kriteria K' + (j + 1) + ' belum diisi.');
      return;
    }
    state.criteria[j].name = name;
  }

  // Call collectAHPData to calculate and display results
  var result = collectAHPData();

  if (result) {
    // Replace with single "Lanjutkan" button to Step 3 (SubKriteria)
    document.getElementById('ahp-btn-row').innerHTML =
      '<button class="btn btn-ghost" onclick="goToStep(1); return false;">' +
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none">' +
      '<path d="M19 12H5M12 19l-7-7 7-7" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>' +
      '</svg>Kembali</button>' +
      '<button class="btn btn-primary" onclick="goToAHPSubKriteriaStep(); return false;">' +
      'Lanjutkan' +
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none">' +
      '<path d="M5 12h14M12 5l7 7-7 7" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>' +
      '</svg></button>';
  }
};

function updateAHPMatrix(i, j) {
  var val =
    parseFloat(document.getElementById('ahp-' + i + '-' + j).value) || 1;
  state.ahpMatrix[i][j] = val;
  state.ahpMatrix[j][i] = 1 / val;
  document.getElementById('ahp-r-' + j + '-' + i).textContent = (
    1 / val
  ).toFixed(3);
}

function collectAHPData() {
  var nc = state.numCrit;
  for (var j = 0; j < nc; j++) {
    var name = document.getElementById('crit-name-' + j).value.trim();
    if (!name) {
      alert('Nama kriteria K' + (j + 1) + ' belum diisi.');
      return false;
    }
    state.criteria[j].name = name;
  }

  // ===== LANGKAH 1: Matriks Perbandingan Berpasangan + Jumlah Kolom =====
  var colSums = [];
  for (var j = 0; j < nc; j++) {
    var sum = 0;
    for (var i = 0; i < nc; i++) sum += state.ahpMatrix[i][j];
    colSums[j] = sum;
  }

  // ===== LANGKAH 2: Matriks Normalisasi =====
  var normMatrix = [];
  for (var i = 0; i < nc; i++) {
    normMatrix[i] = [];
    for (var j = 0; j < nc; j++) {
      normMatrix[i][j] = R3(state.ahpMatrix[i][j] / colSums[j]);
    }
  }

  // ===== LANGKAH 3: Prioritas (Rata-rata Baris) =====
  var priorities = [];
  for (var i = 0; i < nc; i++) {
    var rowSum = 0;
    for (var j = 0; j < nc; j++) rowSum += normMatrix[i][j];
    priorities[i] = R3(rowSum / nc);
  }

  state.ahpPriorities = priorities;
  for (var j = 0; j < nc; j++) state.criteria[j].weight = R3(priorities[j]);

  // ===== LANGKAH 4: Matriks Penjumlahan Setiap Baris =====
  var rowWeightedSum = [];
  for (var i = 0; i < nc; i++) {
    var sum = 0;
    for (var j = 0; j < nc; j++) sum += state.ahpMatrix[i][j] * priorities[j];
    rowWeightedSum[i] = R3(sum);
  }

  // ===== LANGKAH 5: Perhitungan Rasio Konsistensi =====
  var lambdaSum = 0;
  for (var i = 0; i < nc; i++) {
    lambdaSum += rowWeightedSum[i] / priorities[i];
  }
  var lambdaMax = R3(lambdaSum / nc);

  var CI = R3((lambdaMax - nc) / (nc - 1));
  var RI = AHP_RI[nc] || 1.59;
  var CR = R3(CI / RI);

  state.ahpCR = CR;
  state.ahpLambdaMax = lambdaMax;
  state.ahpCI = CI;
  state.ahpColSums = colSums;
  state.ahpNormMatrix = normMatrix;
  state.ahpRowWeightedSum = rowWeightedSum;

  // ===== TAMPILKAN SEMUA LANGKAH =====
  var html = '';

  // LANGKAH 1: Matriks Perbandingan Berpasangan + Jumlah Kolom
  var pwHeader = '<tr><th></th>';
  for (var j = 0; j < nc; j++) pwHeader += '<th>K' + (j + 1) + '</th>';
  pwHeader += '</tr>';

  var pwRows = '';
  for (var i = 0; i < nc; i++) {
    pwRows += '<tr><th>K' + (i + 1) + '</th>';
    for (var j = 0; j < nc; j++) {
      pwRows += '<td>' + fmt3(state.ahpMatrix[i][j]) + '</td>';
    }
    pwRows += '</tr>';
  }

  // Baris jumlah kolom
  var sumRow = '<tr class="sum-row"><th>Jumlah</th>';
  for (var j = 0; j < nc; j++) {
    sumRow += '<td class="norm-value">' + fmt3(colSums[j]) + '</td>';
  }
  sumRow += '</tr>';

  html +=
    '<div class="result-section"><div class="result-card">' +
    '<div class="result-title">' +
    ICON_TABLE +
    ' Matriks Perbandingan</div>' +
    '<div class="table-scroll-wrapper"><table class="norm-table"><thead>' +
    pwHeader +
    '</thead><tbody>' +
    pwRows +
    sumRow +
    '</tbody></table></div></div></div>';

  // LANGKAH 2: Matriks Nilai Kriteria (Normalisasi) + Prioritas
  var normHeader = '<tr><th></th>';
  for (var j = 0; j < nc; j++) normHeader += '<th>K' + (j + 1) + '</th>';
  normHeader += '<th>Jumlah</th><th>Prioritas</th></tr>';

  var normRows = '';
  for (var i = 0; i < nc; i++) {
    var rowSum = 0;
    var rowCells = '';
    for (var j = 0; j < nc; j++) {
      rowCells += '<td>' + fmt3(normMatrix[i][j]) + '</td>';
      rowSum += normMatrix[i][j];
    }
    normRows +=
      '<tr><th>K' +
      (i + 1) +
      '</th>' +
      rowCells +
      '<td class="norm-value">' +
      fmt3(rowSum) +
      '</td>' +
      '<td class="norm-value" style="font-weight:700;color:var(--purple-light)">' +
      fmt3(priorities[i]) +
      '</td></tr>';
  }

  html +=
    '<div class="result-section"><div class="result-card">' +
    '<div class="result-title">' +
    ICON_SCALE +
    ' Matriks Nilai Kriteria (Normalisasi)</div>' +
    '<p style="font-size:0.8rem;color:var(--text-secondary);margin-bottom:1rem;">Normalisasi: setiap nilai dibagi jumlah kolom. Prioritas = rata-rata setiap baris</p>' +
    '<div class="table-scroll-wrapper"><table class="norm-table"><thead>' +
    normHeader +
    '</thead><tbody>' +
    normRows +
    '</tbody></table></div></div></div>';

  // LANGKAH 3: Matriks Penjumlahan Setiap Baris
  // Setiap sel = Matriks Perbandingan × Prioritas kolom terkait
  var sumBarisHeader = '<tr><th></th>';
  for (var j = 0; j < nc; j++) sumBarisHeader += '<th>K' + (j + 1) + '</th>';
  sumBarisHeader += '<th>Jumlah</th></tr>';

  var sumBarisRows = '';
  var totalJumlah = 0;
  for (var i = 0; i < nc; i++) {
    var rowSum = 0;
    var rowCells = '';
    for (var j = 0; j < nc; j++) {
      // Setiap sel = Matriks Perbandingan × Prioritas kolom
      var sel = R3(state.ahpMatrix[i][j] * priorities[j]);
      rowCells += '<td>' + fmt3(sel) + '</td>';
      rowSum += sel;
    }
    rowSum = R3(rowSum);
    totalJumlah += rowSum;
    sumBarisRows +=
      '<tr><th>K' +
      (i + 1) +
      '</th>' +
      rowCells +
      '<td class="norm-value">' +
      fmt3(rowSum) +
      '</td></tr>';
  }

  html +=
    '<div class="result-section"><div class="result-card">' +
    '<div class="result-title">' +
    ICON_CALC +
    ' Matriks Penjumlahan Setiap Baris</div>' +
    '<p style="font-size:0.8rem;color:var(--text-secondary);margin-bottom:1rem;">Setiap sel = Matriks Perbandingan × Prioritas kolom terkait</p>' +
    '<div class="table-scroll-wrapper"><table class="norm-table"><thead>' +
    sumBarisHeader +
    '</thead><tbody>' +
    sumBarisRows +
    '</tbody></table></div>' +
    '<div style="margin-top:0.75rem;text-align:right;font-weight:700">Jumlah = ' +
    fmt3(totalJumlah) +
    '</div></div></div>';

  // LANGKAH 4: Perhitungan Rasio Konsistensi
  // Simpan Jumlah Per Baris dari tabel sebelumnya untuk digunakan di sini
  var jumlahPerBarisArr = [];

  // Tabel dengan kolom: Jumlah Per Baris | Prioritas | Jumlah
  var konsHeader =
    '<tr><th>Kriteria</th><th>Jumlah Per Baris</th><th>Prioritas</th><th>Jumlah</th></tr>';
  var konsRows = '';
  var totalJumlahKons = 0;
  for (var i = 0; i < nc; i++) {
    // Jumlah Perbaris = diambil dari kolom "Jumlah" di tabel "Matriks Penjumlahan Setiap Baris"
    var jumlahPerkalian = 0;
    for (var j = 0; j < nc; j++) {
      jumlahPerkalian += R3(state.ahpMatrix[i][j] * priorities[j]);
    }
    jumlahPerBarisArr[i] = jumlahPerkalian;

    // Jumlah = Jumlah Per Baris + Prioritas
    var jumlah = R3(jumlahPerkalian + priorities[i]);
    totalJumlahKons += jumlah;
    konsRows +=
      '<tr><td><span class="label-crit">K' +
      (i + 1) +
      '</span></td>' +
      '<td>' +
      fmt3(jumlahPerkalian) +
      '</td>' +
      '<td>' +
      fmt3(priorities[i]) +
      '</td>' +
      '<td class="norm-value">' +
      fmt3(jumlah) +
      '</td></tr>';
  }

  // Rumus >Maks, CI, CR
  var lambdaMaxCalc = R3(totalJumlahKons / nc);
  var RI_val = AHP_RI[nc] || 1.59;
  var CI_calc = R3((lambdaMaxCalc - nc) / (nc - 1));
  var CR_calc = R3(CI_calc / RI_val);

  html +=
    '<div class="result-section"><div class="result-card">' +
    '<div class="result-title">' +
    ICON_CALC +
    ' Perhitungan Rasio Konsistensi</div>' +
    '<div class="table-scroll-wrapper"><table class="norm-table"><thead>' +
    konsHeader +
    '</thead><tbody>' +
    konsRows +
    '</tbody></table></div>' +
    '<div style="margin-top:0.75rem;text-align:right;font-weight:700">Total Jumlah = ' +
    fmt3(totalJumlahKons) +
    '</div>' +
    '<div style="margin-top:1rem;padding:0.75rem;background:rgba(139,92,246,0.05);border-radius:var(--radius-md);font-size:0.85rem;">' +
    '<div style="margin-bottom:1rem;text-align:center;">' +
    '<span style="vertical-align:middle;">&lambda;<sub>max</sub></span>' +
    '<span style="vertical-align:middle;margin:0 0.3rem;">=</span>' +
    '<span style="display:inline-block;vertical-align:middle;text-align:center;">' +
    '<span style="display:block;border-bottom:1px solid var(--text-primary);padding:0 0.3rem;">&Sigma; Jumlah</span>' +
    '<span style="display:block;padding:0 0.3rem;">n</span>' +
    '</span>' +
    '<span style="vertical-align:middle;margin:0 0.3rem;">=</span>' +
    '<span style="display:inline-block;vertical-align:middle;text-align:center;">' +
    '<span style="display:block;border-bottom:1px solid var(--text-primary);padding:0 0.3rem;">' +
    fmt3(totalJumlahKons) +
    '</span>' +
    '<span style="display:block;padding:0 0.3rem;">' +
    nc +
    '</span>' +
    '</span>' +
    '<span style="vertical-align:middle;margin:0 0.3rem;">=</span>' +
    '<span style="vertical-align:middle;font-weight:700;">' +
    fmt3(lambdaMaxCalc) +
    '</span>' +
    '</div>' +
    '<div style="margin-bottom:1rem;text-align:center;">' +
    '<span style="vertical-align:middle;">CI</span>' +
    '<span style="vertical-align:middle;margin:0 0.3rem;">=</span>' +
    '<span style="display:inline-block;vertical-align:middle;text-align:center;">' +
    '<span style="display:block;border-bottom:1px solid var(--text-primary);padding:0 0.3rem;">&lambda;<sub>max</sub> - n</span>' +
    '<span style="display:block;padding:0 0.3rem;">n - 1</span>' +
    '</span>' +
    '<span style="vertical-align:middle;margin:0 0.3rem;">=</span>' +
    '<span style="display:inline-block;vertical-align:middle;text-align:center;">' +
    '<span style="display:block;border-bottom:1px solid var(--text-primary);padding:0 0.3rem;">' +
    fmt3(lambdaMaxCalc) +
    ' - ' +
    nc +
    '</span>' +
    '<span style="display:block;padding:0 0.3rem;">' +
    (nc - 1) +
    '</span>' +
    '</span>' +
    '<span style="vertical-align:middle;margin:0 0.3rem;">=</span>' +
    '<span style="vertical-align:middle;font-weight:700;">' +
    fmt3(CI_calc) +
    '</span>' +
    '</div>' +
    '<div style="margin-bottom:1rem;text-align:center;">' +
    '<strong>IR</strong> = ' +
    RI_val +
    ' (n = ' +
    nc +
    ')' +
    '</div>' +
    '<div style="margin-bottom:0.75rem;text-align:center;">' +
    '<span style="vertical-align:middle;">CR</span>' +
    '<span style="vertical-align:middle;margin:0 0.3rem;">=</span>' +
    '<span style="display:inline-block;vertical-align:middle;text-align:center;">' +
    '<span style="display:block;border-bottom:1px solid var(--text-primary);padding:0 0.3rem;">CI</span>' +
    '<span style="display:block;padding:0 0.3rem;">IR</span>' +
    '</span>' +
    '<span style="vertical-align:middle;margin:0 0.3rem;">=</span>' +
    '<span style="display:inline-block;vertical-align:middle;text-align:center;">' +
    '<span style="display:block;border-bottom:1px solid var(--text-primary);padding:0 0.3rem;">' +
    fmt3(CI_calc) +
    '</span>' +
    '<span style="display:block;padding:0 0.3rem;">' +
    RI_val +
    '</span>' +
    '</span>' +
    '<span style="vertical-align:middle;margin:0 0.3rem;">=</span>' +
    '<span style="vertical-align:middle;font-weight:700;">' +
    fmt3(CR_calc) +
    '</span>' +
    '</div>' +
    '<div style="padding:0.5rem;background:rgba(' +
    (CR_calc < 0.1 ? '34,197,94' : '239,68,68') +
    ',0.15);border-radius:var(--radius-sm);font-size:0.9rem;font-weight:700;text-align:center;border:1px solid ' +
    (CR_calc < 0.1 ? 'rgba(34,197,94,0.3)' : 'rgba(239,68,68,0.3)') +
    ';' +
    '">' +
    (CR_calc < 0.1
      ? '\u2713 CR < 0,1 \u2192 PERHITUNGAN KONSISTEN'
      : '\u26A0 CR >= 0,1 \u2192 PERHITUNGAN TIDAK KONSISTEN') +
    '</div></div></div></div>';

  // LANGKAH 5: Matriks Nilai SubKriteria
  // Prioritas SubKriteria = Prioritas / Prioritas Terbesar
  var maxPriority = 0;
  for (var i = 0; i < nc; i++) {
    if (priorities[i] > maxPriority) maxPriority = priorities[i];
  }

  var subKritRows = '';
  for (var i = 0; i < nc; i++) {
    var subKrit = R3(priorities[i] / maxPriority);
    subKritRows +=
      '<tr><td><span class="label-crit">K' +
      (i + 1) +
      '</span></td>' +
      '<td>' +
      fmt3(priorities[i]) +
      '</td>' +
      '<td class="norm-value" style="font-weight:700">' +
      fmt3(subKrit) +
      '</td></tr>';
  }

  html +=
    '<div class="result-section"><div class="result-card">' +
    '<div class="result-title">' +
    ICON_CHART +
    ' Matriks Nilai SubKriteria</div>' +
    '<p style="font-size:0.8rem;color:var(--text-secondary);margin-bottom:1rem;">Prioritas SubKriteria = Prioritas / Prioritas Terbesar (' +
    fmt3(maxPriority) +
    ')</p>' +
    '<div class="table-scroll-wrapper"><table class="norm-table"><thead><tr><th>Kriteria</th><th>Prioritas</th><th>Prioritas SubKriteria</th></tr></thead><tbody>' +
    subKritRows +
    '</tbody></table></div></div></div>';

  document.getElementById('ahp-consistency').innerHTML = html;

  if (CR_calc > 0.1) {
    alert(
      'CR = ' +
        fmt3(CR_calc) +
        ' > 0,1 \u2192 TIDAK KONSISTEN! Dosen menyuruh hitung ulang. Silahkan perbaiki matriks perbandingan.',
    );
    return false;
  }
  return true;
}

function calculateAHP() {
  var d = getCommonData(),
    na = d.na,
    nc = d.nc,
    crit = d.crit,
    mat = d.mat;
  var mm = getColMaxMin(mat, nc),
    colMax = mm.colMax,
    colMin = mm.colMin;

  // Cari prioritas terbesar untuk prioritas subkriteria
  var maxPriority = 0;
  for (var j = 0; j < nc; j++) {
    if (state.ahpPriorities[j] > maxPriority)
      maxPriority = state.ahpPriorities[j];
  }

  // Hitung prioritas subkriteria = prioritas / prioritas terbesar
  var subKriteria = [];
  for (var j = 0; j < nc; j++) {
    subKriteria[j] = R4(state.ahpPriorities[j] / maxPriority);
  }

  // SAW-like calculation with AHP-derived weights
  var R = [];
  for (var i = 0; i < na; i++) {
    R[i] = [];
    for (var j = 0; j < nc; j++) {
      var x = mat[i][j];
      if (crit[j].type === 'benefit')
        R[i][j] = colMax[j] !== 0 ? R4(x / colMax[j]) : 0;
      else R[i][j] = x !== 0 ? R4(colMin[j] / x) : 0;
    }
  }

  var V = [];
  for (var i = 0; i < na; i++) {
    var sum = 0;
    for (var j = 0; j < nc; j++) sum += R4(R[i][j] * crit[j].weight);
    V[i] = R3(sum);
  }

  var ranked = V.map(function (v, i) {
    return { alt: 'A' + (i + 1), score: v };
  }).sort(function (a, b) {
    return b.score - a.score;
  });

  var html = renderBanner(ranked[0], 'AHP', 'Skor AHP tertinggi');

  // Tabel Prioritas dan Prioritas SubKriteria
  var subKritRows = '';
  for (var j = 0; j < nc; j++) {
    subKritRows +=
      '<tr><td><span class="label-crit">' +
      crit[j].label +
      '</span></td>' +
      '<td>' +
      fmt(state.ahpPriorities[j]) +
      '</td>' +
      '<td class="norm-value" style="font-weight:700">' +
      fmt(subKriteria[j]) +
      '</td></tr>';
  }

  html +=
    '<div class="result-section"><div class="result-card">' +
    '<div class="result-title">' +
    ICON_SCALE +
    ' Prioritas & Prioritas SubKriteria</div>' +
    '<p style="font-size:0.8rem;color:var(--text-secondary);margin-bottom:1rem;">Prioritas SubKriteria = Prioritas / Prioritas Terbesar (' +
    fmt3(maxPriority) +
    ')</p>' +
    '<div class="table-scroll-wrapper"><table class="norm-table"><thead><tr><th>Kriteria</th><th>Prioritas</th><th>Prioritas SubKriteria</th></tr></thead><tbody>' +
    subKritRows +
    '</tbody></table></div></div></div>';

  // Matriks Keputusan Asli
  html += renderOriginalMatrix(mat, crit, colMax, colMin);

  // Matriks Normalisasi
  html += renderNormMatrix(
    R,
    crit,
    'Langkah 1 \u2014 Matriks Normalisasi (R)',
    'Benefit \u2192 r = x / max(x) &nbsp;|&nbsp; Cost \u2192 r = min(x) / x',
  );

  // Perhitungan Nilai Akhir
  var logE = '';
  for (var i = 0; i < na; i++) {
    var parts = '';
    for (var j = 0; j < nc; j++) {
      if (j > 0) parts += ' + ';
      parts +=
        '<span class="val-r">' +
        fmt(R[i][j]) +
        '</span> \u00D7 <span class="val-w">' +
        fmt(crit[j].weight) +
        '</span>';
    }
    logE +=
      '<div class="log-entry"><div class="log-alt">Alternatif A' +
      (i + 1) +
      '</div>' +
      '<div class="log-formula">V<sub>A' +
      (i + 1) +
      '</sub> = ' +
      parts +
      '</div>' +
      '<div class="log-result">= ' +
      fmt(V[i]) +
      '</div></div>';
  }
  html +=
    '<div class="result-section"><div class="result-card">' +
    '<div class="result-title">' +
    ICON_CALC +
    ' Langkah 2 \u2014 Perhitungan Nilai Akhir</div>' +
    '<p style="font-size:0.8rem;color:var(--text-secondary);margin-bottom:1rem;">V<sub>i</sub> = \u03A3 (r<sub>ij</sub> \u00D7 w<sub>j</sub>)</p>' +
    '<div class="calc-log">' +
    logE +
    '</div></div></div>';

  html += renderRanking(ranked, 'AHP');
  document.getElementById('results-area').innerHTML = html;
}

// =============================================================
//   TOPSIS
// =============================================================
function calculateTOPSIS() {
  var d = getCommonData(),
    na = d.na,
    nc = d.nc,
    crit = d.crit,
    mat = d.mat;
  var mm = getColMaxMin(mat, nc),
    colMax = mm.colMax,
    colMin = mm.colMin;

  // Vector normalization
  var sqrtSumSq = [];
  for (var j = 0; j < nc; j++) {
    var ss = 0;
    for (var i = 0; i < na; i++) ss += mat[i][j] * mat[i][j];
    sqrtSumSq[j] = Math.sqrt(ss);
  }

  var R = [];
  for (var i = 0; i < na; i++) {
    R[i] = [];
    for (var j = 0; j < nc; j++)
      R[i][j] = sqrtSumSq[j] !== 0 ? R4(mat[i][j] / sqrtSumSq[j]) : 0;
  }

  // Weighted normalized
  var Y = [];
  for (var i = 0; i < na; i++) {
    Y[i] = [];
    for (var j = 0; j < nc; j++) Y[i][j] = R4(R[i][j] * crit[j].weight);
  }

  // Ideal solutions
  var Aplus = [],
    Aminus = [];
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

  // Distance
  var Dplus = [],
    Dminus = [];
  for (var i = 0; i < na; i++) {
    var sp = 0,
      sm = 0;
    for (var j = 0; j < nc; j++) {
      sp += Math.pow(Y[i][j] - Aplus[j], 2);
      sm += Math.pow(Y[i][j] - Aminus[j], 2);
    }
    Dplus[i] = R4(Math.sqrt(sp));
    Dminus[i] = R4(Math.sqrt(sm));
  }

  // Closeness
  var C = [];
  for (var i = 0; i < na; i++)
    C[i] =
      Dplus[i] + Dminus[i] !== 0 ? R4(Dminus[i] / (Dplus[i] + Dminus[i])) : 0;

  var ranked = C.map(function (c, i) {
    return { alt: 'A' + (i + 1), score: c };
  }).sort(function (a, b) {
    return b.score - a.score;
  });

  var html = renderBanner(
    ranked[0],
    'TOPSIS',
    'Kedekatan relatif (C) tertinggi',
  );
  html += renderOriginalMatrix(mat, crit, colMax, colMin);
  html += renderNormMatrix(
    R,
    crit,
    'Langkah 2 \u2014 Matriks Normalisasi Vektor (R)',
    'r<sub>ij</sub> = x<sub>ij</sub> / \u221A(\u03A3 x<sub>kj</sub>\u00B2)',
  );
  html += renderNormMatrix(
    Y,
    crit,
    'Langkah 3 \u2014 Matriks Normalisasi Terbobot (Y)',
    'y<sub>ij</sub> = w<sub>j</sub> \u00D7 r<sub>ij</sub>',
  );

  // A+ and A-
  var apTds = '',
    amTds = '';
  for (var j = 0; j < nc; j++) {
    apTds +=
      '<td class="norm-value" style="color:var(--green-light)">' +
      fmt(Aplus[j]) +
      '</td>';
    amTds +=
      '<td class="norm-value" style="color:var(--red)">' +
      fmt(Aminus[j]) +
      '</td>';
  }
  var idealThs = '';
  for (var j = 0; j < nc; j++) idealThs += '<th>' + crit[j].label + '</th>';
  html +=
    '<div class="result-section"><div class="result-card">' +
    '<div class="result-title">' +
    ICON_PLUS +
    ' Langkah 4 \u2014 Solusi Ideal Positif (A\u207A) & Negatif (A\u207B)</div>' +
    '<div class="table-scroll-wrapper"><table class="norm-table"><thead><tr><th></th>' +
    idealThs +
    '</tr></thead><tbody>' +
    '<tr><td style="font-weight:700;color:var(--green-light)">A\u207A</td>' +
    apTds +
    '</tr>' +
    '<tr><td style="font-weight:700;color:var(--red)">A\u207B</td>' +
    amTds +
    '</tr></tbody></table></div></div></div>';

  // Distance & Closeness
  var distRows = '';
  for (var i = 0; i < na; i++) {
    distRows +=
      '<tr><td><span class="label-alt">A' +
      (i + 1) +
      '</span></td><td>' +
      fmt(Dplus[i]) +
      '</td><td>' +
      fmt(Dminus[i]) +
      '</td><td class="norm-value" style="color:var(--green-light);font-weight:700">' +
      fmt(C[i]) +
      '</td></tr>';
  }
  html += renderGenericTable(
    'Langkah 5 \u2014 Jarak & Kedekatan Relatif',
    ICON_CALC,
    ['Alternatif', 'D\u207A', 'D\u207B', 'C (Kedekatan)'],
    distRows,
  );
  html += renderRanking(ranked, 'TOPSIS');
  document.getElementById('results-area').innerHTML = html;
}

// =============================================================
//   MOORA
// =============================================================
function calculateMOORA() {
  var d = getCommonData(),
    na = d.na,
    nc = d.nc,
    crit = d.crit,
    mat = d.mat;
  var mm = getColMaxMin(mat, nc),
    colMax = mm.colMax,
    colMin = mm.colMin;

  // Vector normalization
  var sqrtSumSq = [];
  for (var j = 0; j < nc; j++) {
    var ss = 0;
    for (var i = 0; i < na; i++) ss += mat[i][j] * mat[i][j];
    sqrtSumSq[j] = Math.sqrt(ss);
  }
  var R = [];
  for (var i = 0; i < na; i++) {
    R[i] = [];
    for (var j = 0; j < nc; j++)
      R[i][j] = sqrtSumSq[j] !== 0 ? R4(mat[i][j] / sqrtSumSq[j]) : 0;
  }

  // Weighted
  var W = [];
  for (var i = 0; i < na; i++) {
    W[i] = [];
    for (var j = 0; j < nc; j++) W[i][j] = R4(R[i][j] * crit[j].weight);
  }

  // Yi = benefit - cost
  var Yi = [];
  for (var i = 0; i < na; i++) {
    var ben = 0,
      cos = 0;
    for (var j = 0; j < nc; j++) {
      if (crit[j].type === 'benefit') ben += W[i][j];
      else cos += W[i][j];
    }
    Yi[i] = R4(ben - cos);
  }

  var ranked = Yi.map(function (y, i) {
    return { alt: 'A' + (i + 1), score: y };
  }).sort(function (a, b) {
    return b.score - a.score;
  });

  var html = renderBanner(ranked[0], 'MOORA', 'Nilai Yi tertinggi');
  html += renderOriginalMatrix(mat, crit, colMax, colMin);
  html += renderNormMatrix(
    R,
    crit,
    'Langkah 2 \u2014 Matriks Normalisasi (R)',
    'r<sub>ij</sub> = x<sub>ij</sub> / \u221A(\u03A3 x<sub>kj</sub>\u00B2)',
  );
  html += renderNormMatrix(
    W,
    crit,
    'Langkah 3 \u2014 Matriks Normalisasi Terbobot',
    'w<sub>ij</sub> = w<sub>j</sub> \u00D7 r<sub>ij</sub>',
  );

  // Yi table
  var yRows = '';
  for (var i = 0; i < na; i++) {
    var ben = 0,
      cos = 0;
    for (var j = 0; j < nc; j++) {
      if (crit[j].type === 'benefit') ben += W[i][j];
      else cos += W[i][j];
    }
    yRows +=
      '<tr><td><span class="label-alt">A' +
      (i + 1) +
      '</span></td>' +
      '<td style="color:var(--green-light)">' +
      fmt(R4(ben)) +
      '</td>' +
      '<td style="color:var(--red)">' +
      fmt(R4(cos)) +
      '</td>' +
      '<td class="norm-value" style="font-weight:700">' +
      fmt(Yi[i]) +
      '</td></tr>';
  }
  html += renderGenericTable(
    'Langkah 4 \u2014 Nilai Optimasi (Yi = Max - Min)',
    ICON_CALC,
    ['Alternatif', '\u03A3 Benefit', '\u03A3 Cost', 'Yi'],
    yRows,
  );
  html += renderRanking(ranked, 'MOORA');
  document.getElementById('results-area').innerHTML = html;
}

// =============================================================
//   VIKOR
// =============================================================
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
  document.getElementById('results-area').innerHTML = html;
}

// =============================================================
//   PROMETHEE
// =============================================================
function calculatePROMETHEE() {
  var d = getCommonData(),
    na = d.na,
    nc = d.nc,
    crit = d.crit,
    mat = d.mat;
  var mm = getColMaxMin(mat, nc),
    colMax = mm.colMax,
    colMin = mm.colMin;

  // Preference function (Type I: Usual or Type III: V-Shape)
  var rangeJ = [];
  for (var jj = 0; jj < nc; jj++) rangeJ[jj] = colMax[jj] - colMin[jj];

  function pref(a, b, j) {
    var d;
    if (crit[j].type === 'benefit') d = mat[a][j] - mat[b][j];
    else d = mat[b][j] - mat[a][j];
    if (d <= 0) return 0;
    if (state.prometheeType === 'vshape') {
      var p = rangeJ[j];
      if (p === 0) return 1;
      return d >= p ? 1 : R4(d / p);
    }
    return 1; // Type I: Usual
  }

  // Aggregated preference index
  var pi = [];
  for (var a = 0; a < na; a++) {
    pi[a] = [];
    for (var b = 0; b < na; b++) pi[a][b] = 0;
  }
  for (var a = 0; a < na; a++) {
    for (var b = 0; b < na; b++) {
      if (a === b) continue;
      var sum = 0;
      for (var j = 0; j < nc; j++) sum += crit[j].weight * pref(a, b, j);
      pi[a][b] = R3(sum);
    }
  }

  // Flows
  var phiPlus = [],
    phiMinus = [],
    phiNet = [];
  for (var a = 0; a < na; a++) {
    var entering = 0,
      leaving = 0;
    for (var b = 0; b < na; b++) {
      if (a === b) continue;
      leaving += pi[a][b];
      entering += pi[b][a];
    }
    phiPlus[a] = R4(leaving / (na - 1));
    phiMinus[a] = R4(entering / (na - 1));
    phiNet[a] = R4(phiPlus[a] - phiMinus[a]);
  }

  var ranked = phiNet
    .map(function (p, i) {
      return { alt: 'A' + (i + 1), score: p };
    })
    .sort(function (a, b) {
      return b.score - a.score;
    });

  var html = renderBanner(
    ranked[0],
    'PROMETHEE',
    'Net Flow (\u03C6) tertinggi',
  );
  html += renderOriginalMatrix(mat, crit, colMax, colMin);

  // Preference type info
  var prefLabel =
    state.prometheeType === 'vshape'
      ? 'Type III \u2014 V-Shape (Linear), p = range tiap kriteria'
      : 'Type I \u2014 Usual (Biner)';
  var prefFormula =
    state.prometheeType === 'vshape'
      ? 'P(d) = 0 jika d \u2264 0 &nbsp;|&nbsp; P(d) = d/p jika 0 &lt; d &lt; p &nbsp;|&nbsp; P(d) = 1 jika d \u2265 p'
      : 'P(d) = 0 jika d \u2264 0 &nbsp;|&nbsp; P(d) = 1 jika d &gt; 0';
  html +=
    '<div class="result-section"><div class="result-card" style="padding:1rem 1.25rem;">' +
    '<p style="font-size:0.82rem;color:var(--text-secondary);">Fungsi Preferensi: <strong style="color:var(--cyan-light)">' +
    prefLabel +
    '</strong></p>' +
    '<p style="font-size:0.75rem;color:var(--text-muted);margin-top:0.5rem;font-family:var(--font-mono);">' +
    prefFormula +
    '</p></div></div>';

  // Preference index matrix
  var piHeaders = [''];
  for (var i = 0; i < na; i++) piHeaders.push('A' + (i + 1));
  var piRows = '';
  for (var a = 0; a < na; a++) {
    piRows += '<tr><td><span class="label-alt">A' + (a + 1) + '</span></td>';
    for (var b = 0; b < na; b++)
      piRows +=
        a === b
          ? '<td class="ahp-diagonal">-</td>'
          : '<td>' + fmt(pi[a][b]) + '</td>';
    piRows += '</tr>';
  }
  html += renderGenericTable(
    'Langkah 2 \u2014 Matriks Indeks Preferensi Agregat (\u03C0)',
    ICON_TABLE,
    piHeaders,
    piRows,
  );

  // Flow table
  var flowRows = '';
  for (var i = 0; i < na; i++) {
    flowRows +=
      '<tr><td><span class="label-alt">A' +
      (i + 1) +
      '</span></td>' +
      '<td style="color:var(--green-light)">' +
      fmt(phiPlus[i]) +
      '</td>' +
      '<td style="color:var(--red)">' +
      fmt(phiMinus[i]) +
      '</td>' +
      '<td class="norm-value" style="font-weight:700">' +
      fmt(phiNet[i]) +
      '</td></tr>';
  }
  html += renderGenericTable(
    'Langkah 3 \u2014 Leaving Flow (\u03C6\u207A), Entering Flow (\u03C6\u207B), Net Flow (\u03C6)',
    ICON_CALC,
    [
      'Alternatif',
      '\u03C6\u207A (Leaving)',
      '\u03C6\u207B (Entering)',
      '\u03C6 (Net)',
    ],
    flowRows,
  );

  html += renderRanking(ranked, 'PROMETHEE');
  document.getElementById('results-area').innerHTML = html;
}

// =============================================================
//   ELECTRE
// =============================================================
function calculateELECTRE() {
  var d = getCommonData(),
    na = d.na,
    nc = d.nc,
    crit = d.crit,
    mat = d.mat;
  var mm = getColMaxMin(mat, nc),
    colMax = mm.colMax,
    colMin = mm.colMin;

  // Vector normalization
  var sqrtSumSq = [];
  for (var j = 0; j < nc; j++) {
    var ss = 0;
    for (var i = 0; i < na; i++) ss += mat[i][j] * mat[i][j];
    sqrtSumSq[j] = Math.sqrt(ss);
  }

  var R = [];
  for (var i = 0; i < na; i++) {
    R[i] = [];
    for (var j = 0; j < nc; j++)
      R[i][j] = sqrtSumSq[j] !== 0 ? R4(mat[i][j] / sqrtSumSq[j]) : 0;
  }

  // Weighted normalized
  var V = [];
  for (var i = 0; i < na; i++) {
    V[i] = [];
    for (var j = 0; j < nc; j++) V[i][j] = R4(R[i][j] * crit[j].weight);
  }

  // Concordance and Discordance
  var concordance = [],
    discordance = [];
  for (var k = 0; k < na; k++) {
    concordance[k] = [];
    discordance[k] = [];
    for (var l = 0; l < na; l++) {
      concordance[k][l] = 0;
      discordance[k][l] = 0;
    }
  }

  for (var k = 0; k < na; k++) {
    for (var l = 0; l < na; l++) {
      if (k === l) continue;
      var cS = 0;
      for (var j = 0; j < nc; j++) {
        if (crit[j].type === 'benefit') {
          if (V[k][j] >= V[l][j]) cS += crit[j].weight;
        } else {
          if (V[k][j] <= V[l][j]) cS += crit[j].weight;
        }
      }
      concordance[k][l] = R4(cS);

      var maxAll = 0,
        maxD = 0;
      for (var j = 0; j < nc; j++) {
        var diff = Math.abs(V[k][j] - V[l][j]);
        maxAll = Math.max(maxAll, diff);
        if (crit[j].type === 'benefit') {
          if (V[k][j] < V[l][j]) maxD = Math.max(maxD, diff);
        } else {
          if (V[k][j] > V[l][j]) maxD = Math.max(maxD, diff);
        }
      }
      discordance[k][l] = maxAll !== 0 ? R4(maxD / maxAll) : 0;
    }
  }

  // Thresholds
  var cSumT = 0,
    dSumT = 0,
    count = 0;
  for (var k = 0; k < na; k++)
    for (var l = 0; l < na; l++) {
      if (k === l) continue;
      cSumT += concordance[k][l];
      dSumT += discordance[k][l];
      count++;
    }
  var cThreshold = R4(cSumT / count);
  var dThreshold = R4(dSumT / count);

  // Aggregate dominance
  var E = [];
  for (var k = 0; k < na; k++) {
    E[k] = [];
    for (var l = 0; l < na; l++) E[k][l] = 0;
  }
  for (var k = 0; k < na; k++)
    for (var l = 0; l < na; l++) {
      if (k === l) continue;
      if (concordance[k][l] >= cThreshold && discordance[k][l] <= dThreshold)
        E[k][l] = 1;
    }

  var scores = E.map(function (row) {
    return row.reduce(function (a, b) {
      return a + b;
    }, 0);
  });
  var ranked = scores
    .map(function (s, i) {
      return { alt: 'A' + (i + 1), score: s };
    })
    .sort(function (a, b) {
      return b.score - a.score;
    });

  var html = renderBanner(
    ranked[0],
    'ELECTRE',
    'Dominasi outranking tertinggi',
  );
  html += renderOriginalMatrix(mat, crit, colMax, colMin);
  html += renderNormMatrix(
    R,
    crit,
    'Langkah 2 \u2014 Matriks Normalisasi (R)',
    'r<sub>ij</sub> = x<sub>ij</sub> / \u221A(\u03A3 x<sub>kj</sub>\u00B2)',
  );
  html += renderNormMatrix(
    V,
    crit,
    'Langkah 3 \u2014 Matriks Normalisasi Terbobot (V)',
    'v<sub>ij</sub> = w<sub>j</sub> \u00D7 r<sub>ij</sub>',
  );

  // Concordance matrix
  var cMHeaders = [''];
  for (var i = 0; i < na; i++) cMHeaders.push('A' + (i + 1));
  var cMRows = '';
  for (var k = 0; k < na; k++) {
    cMRows += '<tr><td><span class="label-alt">A' + (k + 1) + '</span></td>';
    for (var l = 0; l < na; l++)
      cMRows +=
        k === l
          ? '<td class="ahp-diagonal">-</td>'
          : '<td>' + fmt(concordance[k][l]) + '</td>';
    cMRows += '</tr>';
  }
  html += renderGenericTable(
    'Langkah 4 \u2014 Matriks Concordance (threshold = ' +
      fmt(cThreshold) +
      ')',
    ICON_TABLE,
    cMHeaders,
    cMRows,
  );

  // Discordance matrix
  var dMRows = '';
  for (var k = 0; k < na; k++) {
    dMRows += '<tr><td><span class="label-alt">A' + (k + 1) + '</span></td>';
    for (var l = 0; l < na; l++)
      dMRows +=
        k === l
          ? '<td class="ahp-diagonal">-</td>'
          : '<td>' + fmt(discordance[k][l]) + '</td>';
    dMRows += '</tr>';
  }
  html += renderGenericTable(
    'Langkah 5 \u2014 Matriks Discordance (threshold = ' +
      fmt(dThreshold) +
      ')',
    ICON_TABLE,
    cMHeaders,
    dMRows,
  );

  // Aggregate dominance matrix
  var eHeaders = [''];
  for (var i = 0; i < na; i++) eHeaders.push('A' + (i + 1));
  eHeaders.push('\u03A3 Dominasi');
  var eMRows = '';
  for (var k = 0; k < na; k++) {
    eMRows += '<tr><td><span class="label-alt">A' + (k + 1) + '</span></td>';
    for (var l = 0; l < na; l++)
      eMRows +=
        k === l
          ? '<td class="ahp-diagonal">-</td>'
          : '<td style="color:' +
            (E[k][l] ? 'var(--green-light)' : 'var(--text-muted)') +
            ';font-weight:' +
            (E[k][l] ? '700' : '400') +
            '">' +
            E[k][l] +
            '</td>';
    eMRows +=
      '<td class="norm-value" style="font-weight:700">' +
      scores[k] +
      '</td></tr>';
  }
  html += renderGenericTable(
    'Langkah 6 \u2014 Matriks Dominasi Agregat (E)',
    ICON_CALC,
    eHeaders,
    eMRows,
  );

  html += renderRanking(ranked, 'ELECTRE');
  document.getElementById('results-area').innerHTML = html;
}

// =============================================================
//   WASPAS
// =============================================================
function calculateWASPAS() {
  var d = getCommonData(),
    na = d.na,
    nc = d.nc,
    crit = d.crit,
    mat = d.mat;
  var mm = getColMaxMin(mat, nc),
    colMax = mm.colMax,
    colMin = mm.colMin;
  var lambda = state.waspasLambda;

  // SAW-style normalization
  var R = [];
  for (var i = 0; i < na; i++) {
    R[i] = [];
    for (var j = 0; j < nc; j++) {
      var x = mat[i][j];
      if (crit[j].type === 'benefit')
        R[i][j] = colMax[j] !== 0 ? R4(x / colMax[j]) : 0;
      else R[i][j] = x !== 0 ? R4(colMin[j] / x) : 0;
    }
  }

  // WSM
  var Q1 = [];
  for (var i = 0; i < na; i++) {
    var sum = 0;
    for (var j = 0; j < nc; j++) sum += R4(R[i][j] * crit[j].weight);
    Q1[i] = R3(sum);
  }

  // WPM
  var Q2 = [];
  for (var i = 0; i < na; i++) {
    var product = 1;
    for (var j = 0; j < nc; j++) product *= Math.pow(R[i][j], crit[j].weight);
    Q2[i] = R4(product);
  }

  // WASPAS
  var Q = [];
  for (var i = 0; i < na; i++) Q[i] = R4(lambda * Q1[i] + (1 - lambda) * Q2[i]);

  var ranked = Q.map(function (q, i) {
    return { alt: 'A' + (i + 1), score: q };
  }).sort(function (a, b) {
    return b.score - a.score;
  });

  var html = renderBanner(ranked[0], 'WASPAS', 'Nilai Q tertinggi');
  html += renderOriginalMatrix(mat, crit, colMax, colMin);
  html += renderNormMatrix(
    R,
    crit,
    'Langkah 2 \u2014 Matriks Normalisasi (R)',
    'Benefit \u2192 r = x / max(x) &nbsp;|&nbsp; Cost \u2192 r = min(x) / x',
  );

  // Q1, Q2, Q table
  var qRows = '';
  for (var i = 0; i < na; i++) {
    qRows +=
      '<tr><td><span class="label-alt">A' +
      (i + 1) +
      '</span></td>' +
      '<td>' +
      fmt(Q1[i]) +
      '</td><td>' +
      fmt(Q2[i]) +
      '</td>' +
      '<td class="norm-value" style="font-weight:700">' +
      fmt(Q[i]) +
      '</td></tr>';
  }
  html += renderGenericTable(
    'Langkah 3 \u2014 WSM (Q\u00B9), WPM (Q\u00B2), WASPAS (Q) | \u03BB = ' +
      lambda,
    ICON_CALC,
    [
      'Alternatif',
      'Q\u00B9 (WSM)',
      'Q\u00B2 (WPM)',
      'Q (\u03BB=' + lambda + ')',
    ],
    qRows,
  );

  html +=
    '<div class="result-section"><div class="result-card" style="padding:1rem 1.25rem;">' +
    '<p style="font-size:0.8rem;color:var(--text-secondary);">Q<sub>i</sub> = \u03BB \u00D7 Q\u00B9<sub>i</sub> + (1 - \u03BB) \u00D7 Q\u00B2<sub>i</sub> = ' +
    lambda +
    ' \u00D7 Q\u00B9 + ' +
    (1 - lambda).toFixed(1) +
    ' \u00D7 Q\u00B2</p></div></div>';

  html += renderRanking(ranked, 'WASPAS');
  document.getElementById('results-area').innerHTML = html;
}

// =============================================================
//   SMART
// =============================================================
function calculateSMART() {
  var d = getCommonData(),
    na = d.na,
    nc = d.nc,
    crit = d.crit,
    mat = d.mat;
  var mm = getColMaxMin(mat, nc),
    colMax = mm.colMax,
    colMin = mm.colMin;

  // Utility
  var U = [];
  for (var i = 0; i < na; i++) {
    U[i] = [];
    for (var j = 0; j < nc; j++) {
      var range = colMax[j] - colMin[j];
      if (range === 0) {
        U[i][j] = 1;
        continue;
      }
      if (crit[j].type === 'benefit')
        U[i][j] = R4((mat[i][j] - colMin[j]) / range);
      else U[i][j] = R4((colMax[j] - mat[i][j]) / range);
    }
  }

  // Score
  var V = [];
  for (var i = 0; i < na; i++) {
    var sum = 0;
    for (var j = 0; j < nc; j++) sum += R4(U[i][j] * crit[j].weight);
    V[i] = R3(sum);
  }

  var ranked = V.map(function (v, i) {
    return { alt: 'A' + (i + 1), score: v };
  }).sort(function (a, b) {
    return b.score - a.score;
  });

  var html = renderBanner(ranked[0], 'SMART', 'Nilai utilitas tertinggi');
  html += renderOriginalMatrix(mat, crit, colMax, colMin);
  html += renderNormMatrix(
    U,
    crit,
    'Langkah 2 \u2014 Matriks Utilitas (U)',
    'Benefit \u2192 u = (x - min) / (max - min) &nbsp;|&nbsp; Cost \u2192 u = (max - x) / (max - min)',
  );

  // Log
  var logE = '';
  for (var i = 0; i < na; i++) {
    var parts = '';
    for (var j = 0; j < nc; j++) {
      if (j > 0) parts += ' + ';
      parts +=
        '<span class="val-r">' +
        fmt(U[i][j]) +
        '</span> \u00D7 <span class="val-w">' +
        fmt(crit[j].weight) +
        '</span>';
    }
    logE +=
      '<div class="log-entry"><div class="log-alt">Alternatif A' +
      (i + 1) +
      '</div>' +
      '<div class="log-formula">V<sub>A' +
      (i + 1) +
      '</sub> = ' +
      parts +
      '</div>' +
      '<div class="log-result">= ' +
      fmt(V[i]) +
      '</div></div>';
  }
  html +=
    '<div class="result-section"><div class="result-card">' +
    '<div class="result-title">' +
    ICON_CALC +
    ' Langkah 3 \u2014 Log Detail Perhitungan</div>' +
    '<p style="font-size:0.8rem;color:var(--text-secondary);margin-bottom:1rem;">Rumus: <code style="background:rgba(255,255,255,0.06);padding:0.2rem 0.5rem;border-radius:4px;font-family:var(--font-mono)">V<sub>i</sub> = \u03A3 (u<sub>ij</sub> \u00D7 w<sub>j</sub>)</code></p>' +
    '<div class="calc-log">' +
    logE +
    '</div></div></div>';

  html += renderRanking(ranked, 'SMART');
  document.getElementById('results-area').innerHTML = html;
}

// ===== METHOD-SPECIFIC PARAMS UI =====
function setupMethodParams() {
  var paramsDiv = document.getElementById('method-params');
  if (!paramsDiv) return;

  if (METHOD.id === 'vikor') {
    paramsDiv.style.display = '';
    paramsDiv.innerHTML =
      '<div class="form-group" style="margin-bottom:1.5rem;">' +
      '<label class="form-label">' +
      ICON_PLUS +
      ' Parameter v (bobot strategi mayoritas)</label>' +
      '<div style="display:flex;align-items:center;gap:1rem;">' +
      '<input type="range" id="vikor-v" min="0" max="1" step="0.1" value="' +
      state.vikorV +
      '" oninput="state.vikorV=parseFloat(this.value);document.getElementById(\'vikor-v-val\').textContent=this.value" style="flex:1" />' +
      '<span id="vikor-v-val" style="font-family:var(--font-mono);font-weight:600;color:var(--cyan-light);min-width:2rem">' +
      state.vikorV +
      '</span>' +
      '</div>' +
      '<span class="form-hint">v=0.5 \u2192 kompromi seimbang, v=1 \u2192 mayoritas rule, v=0 \u2192 veto</span>' +
      '</div>';
  } else if (METHOD.id === 'waspas') {
    paramsDiv.style.display = '';
    paramsDiv.innerHTML =
      '<div class="form-group" style="margin-bottom:1.5rem;">' +
      '<label class="form-label">' +
      ICON_PLUS +
      ' Parameter \u03BB (lambda \u2014 bobot WSM vs WPM)</label>' +
      '<div style="display:flex;align-items:center;gap:1rem;">' +
      '<input type="range" id="waspas-lambda" min="0" max="1" step="0.1" value="' +
      state.waspasLambda +
      '" oninput="state.waspasLambda=parseFloat(this.value);document.getElementById(\'waspas-lambda-val\').textContent=this.value" style="flex:1" />' +
      '<span id="waspas-lambda-val" style="font-family:var(--font-mono);font-weight:600;color:var(--cyan-light);min-width:2rem">' +
      state.waspasLambda +
      '</span>' +
      '</div>' +
      '<span class="form-hint">\u03BB=0 \u2192 murni WPM, \u03BB=0.5 \u2192 seimbang, \u03BB=1 \u2192 murni WSM</span>' +
      '</div>';
  } else if (METHOD.id === 'promethee') {
    paramsDiv.style.display = '';
    paramsDiv.innerHTML =
      '<div class="form-group" style="margin-bottom:1.5rem;">' +
      '<label class="form-label">' +
      ICON_PLUS +
      ' Fungsi Preferensi PROMETHEE</label>' +
      '<div class="type-toggle" style="display:flex;width:100%;border-radius:var(--radius-md);">' +
      '<button class="type-btn' +
      (state.prometheeType === 'usual' ? ' active-benefit' : '') +
      '" id="prom-usual" onclick="setPrometheeType(\'usual\')" type="button" style="flex:1;padding:0.8rem;text-align:left;">Type I \u2014 Usual<br/><span style="font-size:0.65rem;font-weight:400;opacity:0.8;">P(d) = 0 jika d \u2264 0, 1 jika d > 0 (biner)</span></button>' +
      '<button class="type-btn' +
      (state.prometheeType === 'vshape' ? ' active-benefit' : '') +
      '" id="prom-vshape" onclick="setPrometheeType(\'vshape\')" type="button" style="flex:1;padding:0.8rem;text-align:left;">Type III \u2014 V-Shape (Linear)<br/><span style="font-size:0.65rem;font-weight:400;opacity:0.8;">P(d) = d/p, preferensi proporsional terhadap selisih</span></button>' +
      '</div>' +
      '</div>';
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
    vikorV: 0.5,
    waspasLambda: 0.5,
    prometheeType: 'usual',
  };
  document.getElementById('num-alternatives').value = 3;
  document.getElementById('num-criteria').value = 3;
  updateConfigPreview();
  goToStep(1);
  document.getElementById('results-area').innerHTML = '';
}

// ===== AHP SUBKRITERIA DENGAN RANGE - INTEGRATED FLOW =====

// State untuk AHP SubKriteria
state.ahpSubKriteriaRanges = [];
state.ahpAlternatives = [];

/**
 * Go to Step 3 - Matriks SubKriteria dengan Range
 * Called from button in Step 2 after AHP calculation
 */
window.goToAHPSubKriteriaStep = function() {
  try {
    // Initialize ranges with default priorities
    state.ahpSubKriteriaRanges = [];
    for (var j = 0; j < state.numCrit; j++) {
      state.ahpSubKriteriaRanges.push({
        name: state.criteria[j].name,
        priority: state.ahpPriorities[j],
        ranges: [
          { condition: '', priority: 0 },
          { condition: '', priority: 0 },
          { condition: '', priority: 0 },
          { condition: '', priority: 0 }
        ]
      });
    }
    
    // Render range inputs
    renderSubKriteriaRanges();
    
    // Render alternatives input table
    renderAlternativesInput();
    
    // Manually update to step 3 WITHOUT calling goToStep to avoid infinite loop
    for (var s = 1; s <= 4; s++) {
      var el = document.getElementById('step-indicator-' + s);
      var panel = document.getElementById('step-' + s);
      if (!el || !panel) continue;
      
      el.classList.remove('active', 'completed');
      panel.classList.remove('active');
      if (s < 3) el.classList.add('completed');
      if (s === 3) {
        el.classList.add('active');
        panel.classList.add('active');
      }
      if (s < 4) {
        var line = document.getElementById('step-line-' + s);
        if (line) line.classList.toggle('completed', s < 3);
      }
    }
    
    state.currentStep = 3;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } catch (e) {
    console.error('Error in goToAHPSubKriteriaStep:', e);
    alert('Terjadi kesalahan: ' + e.message);
  }
};

/**
 * Render range inputs for Step 3 - PRIORITAS SUBKRITERIA PER KOLOM (SAME FOR ALL CRITERIA)
 */
function renderSubKriteriaRanges() {
  var container = document.getElementById('subkriteria-range-content');
  
  // Fixed range priorities - SAME FOR ALL CRITERIA (PER KOLOM)
  var rangePriorities = [1, 0.466, 0.263, 0.093];
  
  var html = '<div class="result-table-wrapper" style="overflow-x: auto; -webkit-overflow-scrolling: touch; margin-bottom: 1rem;">';
  html += '<table class="result-table" style="width: 100%; border-collapse: collapse; font-size: 0.75rem; min-width: 700px;">';
  
  // Table header
  html += '<thead>';
  html += '<tr style="background: rgba(139, 92, 246, 0.2);">';
  html += '<th rowspan="2" style="padding: 0.75rem 0.5rem; text-align: center; border: 1px solid rgba(255,255,255,0.15); color: var(--purple-light); font-weight: 700; vertical-align: middle; white-space: nowrap;">Kriteria</th>';
  html += '<th colspan="4" style="padding: 0.75rem 0.5rem; text-align: center; border: 1px solid rgba(255,255,255,0.15); color: var(--purple-light); font-weight: 700;">Range Nilai & Prioritas SubKriteria</th>';
  html += '</tr>';
  html += '<tr style="background: rgba(139, 92, 246, 0.15);">';
  for (var r = 1; r <= 4; r++) {
    html += '<th style="padding: 0.75rem 0.5rem; text-align: center; border: 1px solid rgba(255,255,255,0.15); color: var(--text-secondary); font-weight: 600; white-space: nowrap;">';
    html += 'Range ' + r + '<br><span style="font-weight: 400; font-size: 0.65rem; opacity: 0.8;">(Kondisi & Prioritas)</span>';
    html += '</th>';
  }
  html += '</tr></thead><tbody>';
  
  // Table rows - one per criterion
  for (var j = 0; j < state.numCrit; j++) {
    var isEven = j % 2 === 0;
    
    html += '<tr style="' + (isEven ? 'background: rgba(255,255,255,0.03);' : '') + '">';
    
    // Criterion name
    html += '<td style="padding: 0.75rem 0.5rem; text-align: left; border: 1px solid rgba(255,255,255,0.15); font-weight: 700; color: var(--text-primary); vertical-align: top; white-space: nowrap;">';
    html += escapeHtml(state.criteria[j].name);
    html += '</td>';
    
    // 4 ranges - PRIORITAS PER KOLOM (SAME VALUE FOR ALL CRITERIA)
    for (var r = 0; r < 4; r++) {
      html += '<td style="padding: 0.75rem 0.5rem; border: 1px solid rgba(255,255,255,0.15); vertical-align: top; white-space: nowrap;">';
      
      // Condition input
      html += '<input type="text" id="subkriteria-range-' + j + '-' + r + '" class="form-input" required ';
      html += 'placeholder="R' + (r+1) + '" style="width: 100%; font-size: 0.65rem; padding: 0.35rem; margin-bottom: 0.4rem; box-sizing: border-box; background: rgba(0,0,0,0.3); border: 1px solid rgba(255,255,255,0.15); border-radius: var(--radius-sm); color: var(--text-primary); min-width: 90px;">';
      
      // Priority display - SAME FOR ALL CRITERIA (PER KOLOM)
      html += '<div style="font-size: 0.65rem; line-height: 1.3; white-space: nowrap;">';
      html += '<span style="color: var(--text-muted);">Prior:</span> ';
      html += '<span style="font-weight: 700; color: var(--cyan); font-size: 0.7rem;">' + fmt3(rangePriorities[r]) + '</span>';
      html += '</div>';
      
      html += '</td>';
    }
    
    html += '</tr>';
  }
  
  html += '</tbody></table></div>';
  
  // Info box showing calculation
  html += '<div style="margin-top: 1rem; padding: 1rem; background: rgba(34, 211, 238, 0.1); border: 1px solid rgba(34, 211, 238, 0.3); border-radius: var(--radius-md);">';
  html += '<p style="font-size: 0.75rem; color: var(--text-secondary); margin: 0; line-height: 1.4;">';
  html += '<strong style="color: var(--cyan-light);">⚠️ Semua range wajib diisi!</strong><br>';
  html += '<strong style="color: var(--purple-light);">ℹ️ Prioritas SubKriteria</strong> adalah nilai tetap: [1, 0.466, 0.263, 0.093]';
  html += '</p></div>';
  
  container.innerHTML = html;
  
  // Render priorities preview as table too
  var previewContainer = document.getElementById('ahp-priorities-preview');
  var previewHtml = '<div class="result-table-wrapper" style="margin: 0; overflow-x: auto;">';
  previewHtml += '<table class="result-table" style="width: 100%; border-collapse: collapse; font-size: 0.75rem;">';
  previewHtml += '<thead><tr style="background: rgba(139, 92, 246, 0.2);">';
  previewHtml += '<th style="padding: 0.75rem 0.5rem; text-align: center; border: 1px solid rgba(255,255,255,0.15); color: var(--purple-light); font-weight: 700;">Kriteria</th>';
  previewHtml += '<th style="padding: 0.75rem 0.5rem; text-align: center; border: 1px solid rgba(255,255,255,0.15); color: var(--purple-light); font-weight: 700;">Prioritas</th>';
  previewHtml += '<th style="padding: 0.75rem 0.5rem; text-align: center; border: 1px solid rgba(255,255,255,0.15); color: var(--cyan-light); font-weight: 800;">Prioritas SubKriteria</th>';
  previewHtml += '</tr></thead><tbody>';
  
  // Calculate subkriteria priorities for preview (Priority / Max Priority)
  var maxPriority = 0;
  for (var j = 0; j < state.numCrit; j++) {
    if (state.ahpPriorities[j] > maxPriority) {
      maxPriority = state.ahpPriorities[j];
    }
  }
  
  for (var j = 0; j < state.numCrit; j++) {
    previewHtml += '<tr style="background: rgba(255,255,255,0.03);">';
    previewHtml += '<td style="padding: 0.75rem 0.5rem; text-align: left; border: 1px solid rgba(255,255,255,0.15); font-weight: 700; white-space: nowrap;">' + escapeHtml(state.criteria[j].name) + '</td>';
    previewHtml += '<td style="padding: 0.75rem 0.5rem; text-align: center; border: 1px solid rgba(255,255,255,0.15); font-weight: 700; color: var(--cyan-light); white-space: nowrap;">' + fmt3(state.ahpPriorities[j]) + '</td>';
    previewHtml += '<td style="padding: 0.75rem 0.5rem; text-align: center; border: 1px solid rgba(255,255,255,0.15); font-weight: 800; color: var(--purple-light); white-space: nowrap;">' + fmt3(state.ahpPriorities[j] / maxPriority) + '</td>';
    previewHtml += '</tr>';
  }
  
  previewHtml += '</tbody></table></div>';
  previewContainer.innerHTML = previewHtml;
}

/**
 * Update priority display when changed
 */
window.updateRangePriorityDisplay = function(input) {
  var display = input.parentElement.querySelector('.priority-display');
  var val = parseFloat(input.value) || 0;
  display.textContent = fmt3(val);
};

/**
 * Go to Step 4 - Hasil (calculate and show results)
 */
window.goToAHPSubKriteriaData = function() {
  try {
    // This function is no longer used - removed
  } catch (e) {
    console.error('Error:', e);
  }
  return false;
};

/**
 * Render alternatives input section - TABLE FORMAT (COMPACT & RESPONSIVE)
 */
function renderAlternativesInput() {
  var container = document.getElementById('alternatives-container');
  container.innerHTML = '';
  
  var html = '<div class="result-table-wrapper" style="overflow-x: auto; -webkit-overflow-scrolling: touch; margin-top: 1rem;">';
  html += '<table class="result-table" style="width: 100%; border-collapse: collapse; font-size: 0.7rem; min-width: 500px;" id="alternatives-table">';
  
  // Header
  html += '<thead><tr style="background: rgba(139, 92, 246, 0.2);">';
  html += '<th style="padding: 0.5rem 0.3rem; text-align: center; border: 1px solid rgba(255,255,255,0.15); color: var(--purple-light); font-weight: 700; white-space: nowrap; width: 50px;">No</th>';
  html += '<th style="padding: 0.5rem 0.3rem; text-align: left; border: 1px solid rgba(255,255,255,0.15); color: var(--purple-light); font-weight: 700; white-space: nowrap;">Nama</th>';
  
  for (var j = 0; j < state.numCrit; j++) {
    html += '<th style="padding: 0.5rem 0.3rem; text-align: center; border: 1px solid rgba(255,255,255,0.15); color: var(--purple-light); font-weight: 700; white-space: nowrap; max-width: 80px;">';
    var shortName = state.criteria[j].name.length > 10 ? state.criteria[j].name.substring(0, 10) + '..' : state.criteria[j].name;
    html += shortName;
    html += '</th>';
  }
  
  html += '<th style="padding: 0.5rem 0.3rem; text-align: center; border: 1px solid rgba(255,255,255,0.15); color: var(--purple-light); font-weight: 700; white-space: nowrap; width: 50px;">Aksi</th>';
  html += '</tr></thead><tbody id="alternatives-table-body">';
  
  // Add default rows based on numAlt
  for (var i = 0; i < state.numAlt; i++) {
    html += createAlternativeRow(i);
  }
  
  html += '</tbody></table></div>';
  
  container.innerHTML = html;
}

/**
 * Create alternative row HTML - COMPACT
 */
function createAlternativeRow(index) {
  var html = '<tr class="alternative-row" style="background: rgba(255,255,255,0.02);">';
  
  html += '<td style="padding: 0.4rem 0.2rem; border: 1px solid rgba(255,255,255,0.15); text-align: center;">';
  html += '<input type="number" class="alt-no form-input" value="' + (index + 1) + '" min="1" style="text-align: center; width: 40px; font-size: 0.7rem; padding: 0.3rem;">';
  html += '</td>';
  
  html += '<td style="padding: 0.4rem 0.2rem; border: 1px solid rgba(255,255,255,0.15);">';
  html += '<input type="text" class="alt-name form-input" placeholder="Nama" style="width: 100%; font-size: 0.7rem; padding: 0.3rem;">';
  html += '</td>';
  
  for (var j = 0; j < state.numCrit; j++) {
    html += '<td style="padding: 0.4rem 0.2rem; border: 1px solid rgba(255,255,255,0.15); text-align: center;">';
    html += '<input type="number" class="alt-value-' + j + ' form-input" step="0.01" placeholder="0" style="text-align: center; width: 60px; font-size: 0.7rem; padding: 0.3rem;">';
    html += '</td>';
  }
  
  html += '<td style="padding: 0.4rem 0.2rem; border: 1px solid rgba(255,255,255,0.15); text-align: center;">';
  html += '<button class="btn btn-ghost" type="button" onclick="removeAlternativeRow(this); return false;" style="padding: 0.2rem; min-width: 28px; min-height: 28px;" title="Hapus">';
  html += '<svg width="12" height="12" viewBox="0 0 24 24" fill="none"><path d="M18 6L6 18M6 6l12 12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  html += '</button></td>';
  
  html += '</tr>';
  return html;
}

/**
 * Add alternative row - COMPACT
 */
window.addAlternativeRow = function() {
  var tbody = document.getElementById('alternatives-table-body');
  if (!tbody) {
    console.error('ERROR: alternatives-table-body not found!');
    alert('Error: Tabel alternatif tidak ditemukan. Silakan refresh halaman.');
    return;
  }
  
  var index = tbody.querySelectorAll('.alternative-row').length;
  var row = document.createElement('tr');
  row.className = 'alternative-row';
  row.style.cssText = 'background: rgba(255,255,255,0.02);';
  
  var html = '';
  html += '<td style="padding: 0.4rem 0.2rem; border: 1px solid rgba(255,255,255,0.15); text-align: center;">';
  html += '<input type="number" class="alt-no form-input" value="' + (index + 1) + '" min="1" style="text-align: center; width: 40px; font-size: 0.7rem; padding: 0.3rem;">';
  html += '</td>';
  
  html += '<td style="padding: 0.4rem 0.2rem; border: 1px solid rgba(255,255,255,0.15);">';
  html += '<input type="text" class="alt-name form-input" placeholder="Nama" style="width: 100%; font-size: 0.7rem; padding: 0.3rem;">';
  html += '</td>';
  
  for (var j = 0; j < state.numCrit; j++) {
    html += '<td style="padding: 0.4rem 0.2rem; border: 1px solid rgba(255,255,255,0.15); text-align: center;">';
    html += '<input type="number" class="alt-value-' + j + ' form-input" step="0.01" placeholder="0" style="text-align: center; width: 60px; font-size: 0.7rem; padding: 0.3rem;">';
    html += '</td>';
  }
  
  html += '<td style="padding: 0.4rem 0.2rem; border: 1px solid rgba(255,255,255,0.15); text-align: center;">';
  html += '<button class="btn btn-ghost" type="button" onclick="removeAlternativeRow(this); return false;" style="padding: 0.2rem; min-width: 28px; min-height: 28px;" title="Hapus">';
  html += '<svg width="12" height="12" viewBox="0 0 24 24" fill="none"><path d="M18 6L6 18M6 6l12 12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  html += '</button></td>';
  
  row.innerHTML = html;
  tbody.appendChild(row);
};

/**
 * Remove alternative row
 */
window.removeAlternativeRow = function(btn) {
  var tbody = document.getElementById('alternatives-table-body');
  var rows = tbody.querySelectorAll('.alternative-row');
  if (rows.length > 1) {
    btn.closest('.alternative-row').remove();
    // Renumber
    tbody.querySelectorAll('.alt-no').forEach(function(input, i) {
      input.value = i + 1;
    });
  }
};

/**
 * Remove alternative row
 */
window.removeAlternativeRow = function(btn) {
  var tbody = document.getElementById('alternatives-table-body');
  var rows = tbody.querySelectorAll('.alternative-row');
  if (rows.length > 1) {
    btn.closest('.alternative-row').remove();
    // Renumber
    tbody.querySelectorAll('.alt-no').forEach(function(input, i) {
      input.value = i + 1;
    });
  }
};

/**
 * Match value against range condition - return priority
 */
function matchRange(value, ranges) {
  var idx = matchRangeIndex(value, ranges);
  return ranges[idx].priority;
}

/**
 * Match value against range condition - return index
 */
function matchRangeIndex(value, ranges) {
  for (var r = 0; r < ranges.length; r++) {
    var condition = ranges[r].condition;
    if (!condition || condition.trim() === '') continue;
    
    var cond = condition.trim().toLowerCase();
    
    // Single value: "4"
    if (/^\d+(\.\d+)?$/.test(cond)) {
      if (Math.abs(value - parseFloat(cond)) < 0.01) {
        return r;
      }
    }
    
    // Range: "3.60-3.90"
    var rangeMatch = cond.match(/^([\d,\.]+)\s*-\s*([\d,\.]+)$/);
    if (rangeMatch) {
      var min = parseFloat(rangeMatch[1].replace(',', '.'));
      var max = parseFloat(rangeMatch[2].replace(',', '.'));
      if (value >= min && value <= max) {
        return r;
      }
    }
    
    // Greater than: ">3"
    var gtMatch = cond.match(/^>\s*(\d+(\.\d+)?)$/);
    if (gtMatch && value > parseFloat(gtMatch[1])) {
      return r;
    }
    
    // Less than: "<2"
    var ltMatch = cond.match(/^<\s*(\d+(\.\d+)?)$/);
    if (ltMatch && value < parseFloat(ltMatch[1])) {
      return r;
    }
    
    // Greater or equal: ">=3"
    var geMatch = cond.match(/^>=\s*(\d+(\.\d+)?)$/);
    if (geMatch && value >= parseFloat(geMatch[1])) {
      return r;
    }
    
    // Less or equal: "<=1.5"
    var leMatch = cond.match(/^<=\s*(\d+(\.\d+)?)$/);
    if (leMatch && value <= parseFloat(leMatch[1])) {
      return r;
    }
  }
  
  // Default to last range if no match
  return ranges.length - 1;
}

/**
 * Calculate final AHP with ranges - STEP 4
 */
window.calculateAHPFinal = function() {
  try {
    // Save range conditions
    var hasEmptyRange = false;
    var emptyFieldCount = 0;
    
    for (var j = 0; j < state.numCrit; j++) {
      for (var r = 0; r < 4; r++) {
        var conditionInput = document.getElementById('subkriteria-range-' + j + '-' + r);
        if (conditionInput) {
          var condition = conditionInput.value.trim();
          if (!condition) {
            hasEmptyRange = true;
            emptyFieldCount++;
          }
          state.ahpSubKriteriaRanges[j].ranges[r] = { 
            condition: condition, 
            priority: 0 // Will be calculated
          };
        }
      }
    }
    
    if (hasEmptyRange) {
      alert('⚠️ Semua range wajib diisi!\n\nMasih ada ' + emptyFieldCount + ' field kondisi range yang kosong.');
      return false;
    }
    
    // Calculate subkriteria priorities from Step 2 (Priority / Max Priority)
    var maxPriority = 0;
    for (var j = 0; j < state.numCrit; j++) {
      if (state.ahpPriorities[j] > maxPriority) {
        maxPriority = state.ahpPriorities[j];
      }
    }
    
    // Fixed range priorities [1, 0.466, 0.263, 0.093]
    var rangePriorities = [1, 0.466, 0.263, 0.093];
    
    // Calculate final priorities: Range Priority × SubKriteria Priority
    // SubKriteria Priority = Criterion Priority / Max Priority
    for (var j = 0; j < state.numCrit; j++) {
      var subKritPriority = state.ahpPriorities[j] / maxPriority;
      for (var r = 0; r < 4; r++) {
        state.ahpSubKriteriaRanges[j].ranges[r].priority = R4(rangePriorities[r] * subKritPriority);
      }
    }
    
    // Collect alternative data from table
    var alternatives = [];
    var tbody = document.getElementById('alternatives-table-body');
    if (!tbody) {
      alert('Tidak ada data alternatif.');
      return false;
    }
    
    var rows = tbody.querySelectorAll('.alternative-row');
    if (rows.length === 0) {
      alert('Belum ada data alternatif. Silakan tambah alternatif terlebih dahulu.');
      return false;
    }
    
    rows.forEach(function(row) {
      var alt = {
        no: parseInt(row.querySelector('.alt-no').value) || 1,
        name: row.querySelector('.alt-name').value || 'Alternatif ' + row.querySelector('.alt-no').value,
        values: []
      };
      for (var j = 0; j < state.numCrit; j++) {
        var valInput = row.querySelector('.alt-value-' + j);
        if (valInput) {
          var val = parseFloat(valInput.value);
          if (isNaN(val)) {
            alert('Nilai ' + state.criteria[j].name + ' untuk ' + alt.name + ' belum diisi.');
            throw new Error('Missing value');
          }
          alt.values.push(val);
        } else {
          alt.values.push(0);
        }
      }
      alternatives.push(alt);
    });
    
    // Calculate results
    var results = [];
    for (var i = 0; i < alternatives.length; i++) {
      var alt = alternatives[i];
      var result = {
        no: alt.no,
        name: alt.name,
        details: [],
        total: 0
      };
      
      for (var j = 0; j < state.numCrit; j++) {
        var value = alt.values[j];
        var rangeIdx = matchRangeIndex(value, state.ahpSubKriteriaRanges[j].ranges);
        var matchedPriority = state.ahpSubKriteriaRanges[j].ranges[rangeIdx].priority;
        
        result.details.push({
          criterion: state.criteria[j].name,
          value: value,
          rangeIndex: rangeIdx + 1,
          matchedPriority: matchedPriority,
          criterionPriority: state.ahpPriorities[j],
          result: matchedPriority
        });
        result.total = R4(result.total + matchedPriority);
      }
      
      results.push(result);
    }
    
    // Sort by total (descending) and add rank
    results.sort(function(a, b) { return b.total - a.total; });
    for (var i = 0; i < results.length; i++) {
      results[i].rank = i + 1;
    }
    
    // Render results in nice table
    renderFinalResults(results);
    
    // Go to step 4 (results)
    goToStep(4);
    
    // Scroll to results after a short delay
    setTimeout(function() {
      document.getElementById('results-table-container').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 300);
  } catch (e) {
    if (e.message !== 'Missing value') {
      console.error('Error in calculateAHPFinal:', e);
      alert('Terjadi kesalahan saat menghitung: ' + e.message);
    }
  }
  return false;
};

/**
 * Render final results with nice table - LIKE THE MANUAL EXAMPLE (RESPONSIVE)
 */
function renderFinalResults(results) {
  var container = document.getElementById('results-table-container');
  
  var html = '<div class="result-table-wrapper" style="overflow-x: auto; -webkit-overflow-scrolling: touch; margin: 1rem 0;">';
  html += '<table class="result-table" style="width: 100%; border-collapse: collapse; font-size: 0.7rem; min-width: 650px;">';
  
  // Table header - TWO ROWS like manual example
  html += '<thead>';
  html += '<tr style="background: rgba(139, 92, 246, 0.2);">';
  html += '<th rowspan="2" style="padding: 0.5rem 0.3rem; text-align: center; border: 1px solid rgba(255,255,255,0.15); color: var(--purple-light); font-weight: 800; white-space: nowrap;">Rank</th>';
  html += '<th rowspan="2" style="padding: 0.5rem 0.3rem; text-align: center; border: 1px solid rgba(255,255,255,0.15); color: var(--purple-light); font-weight: 700; white-space: nowrap;">No</th>';
  html += '<th rowspan="2" style="padding: 0.5rem 0.3rem; text-align: left; border: 1px solid rgba(255,255,255,0.15); color: var(--purple-light); font-weight: 700; white-space: nowrap;">Nama</th>';
  
  // Criterion headers (colspan=2 each)
  for (var j = 0; j < state.numCrit; j++) {
    html += '<th colspan="2" style="padding: 0.5rem 0.2rem; text-align: center; border: 1px solid rgba(255,255,255,0.15); color: var(--purple-light); font-weight: 700; white-space: nowrap;">';
    var shortName = state.criteria[j].name.length > 12 ? state.criteria[j].name.substring(0, 12) + '..' : state.criteria[j].name;
    html += shortName;
    html += '</th>';
  }
  
  html += '<th rowspan="2" style="padding: 0.5rem 0.3rem; text-align: center; border: 1px solid rgba(255,255,255,0.15); background: rgba(34, 211, 238, 0.2); color: var(--cyan-light); font-weight: 800; font-size: 0.75rem; white-space: nowrap;">Jumlah</th>';
  html += '</tr>';
  
  // Second header row
  html += '<tr style="background: rgba(139, 92, 246, 0.15);">';
  for (var j = 0; j < state.numCrit; j++) {
    html += '<th style="padding: 0.3rem 0.15rem; text-align: center; border: 1px solid rgba(255,255,255,0.15); color: var(--text-secondary); font-weight: 600; font-size: 0.6rem; white-space: nowrap;">Nilai</th>';
    html += '<th style="padding: 0.3rem 0.15rem; text-align: center; border: 1px solid rgba(255,255,255,0.15); color: var(--text-secondary); font-weight: 600; font-size: 0.6rem; white-space: nowrap;">Hitungan</th>';
  }
  html += '</tr>';
  html += '</thead>';
  
  // Table body
  html += '<tbody>';
  for (var i = 0; i < results.length; i++) {
    var r = results[i];
    var isEven = i % 2 === 0;
    
    // Rank badge color
    var rankBg = r.rank === 1 ? 'rgba(234, 179, 8, 0.3)' : r.rank === 2 ? 'rgba(148, 163, 184, 0.3)' : r.rank === 3 ? 'rgba(239, 68, 68, 0.3)' : 'transparent';
    var rankColor = r.rank === 1 ? '#fbbf24' : r.rank === 2 ? '#94a3b8' : r.rank === 3 ? '#ef4444' : 'var(--text-primary)';
    
    html += '<tr style="' + (isEven ? 'background: rgba(255,255,255,0.03);' : '') + '">';
    
    // Rank
    html += '<td style="padding: 0.5rem 0.3rem; text-align: center; border: 1px solid rgba(255,255,255,0.15);">';
    html += '<span style="display: inline-block; padding: 0.2rem 0.5rem; border-radius: var(--radius-sm); font-weight: 800; font-size: 0.7rem; background: ' + rankBg + '; color: ' + rankColor + ';">#' + r.rank + '</span>';
    html += '</td>';
    
    // No
    html += '<td style="padding: 0.5rem 0.3rem; text-align: center; border: 1px solid rgba(255,255,255,0.15); font-weight: 700; white-space: nowrap;">' + r.no + '</td>';
    
    // Name
    html += '<td style="padding: 0.5rem 0.3rem; text-align: left; border: 1px solid rgba(255,255,255,0.15); font-weight: 700; color: var(--text-primary); white-space: nowrap; max-width: 150px; overflow: hidden; text-overflow: ellipsis;">' + escapeHtml(r.name) + '</td>';
    
    // Details for each criterion
    for (var j = 0; j < r.details.length; j++) {
      var d = r.details[j];
      // Nilai column
      html += '<td style="padding: 0.3rem 0.15rem; text-align: center; border: 1px solid rgba(255,255,255,0.15); font-weight: 700; color: var(--text-primary); white-space: nowrap;">' + fmt3(d.result) + '</td>';
      // Hitungan column - SHOW FULL CALCULATION LIKE MANUAL
      html += '<td style="padding: 0.3rem 0.15rem; text-align: center; border: 1px solid rgba(255,255,255,0.15); font-family: \'JetBrains Mono\', monospace; font-size: 0.55rem; color: var(--text-muted); white-space: nowrap;">';
      html += fmt3(d.matchedPriority / state.ahpPriorities[j]) + '×' + fmt3(state.ahpPriorities[j]) + '=' + fmt3(d.result);
      html += '</td>';
    }
    
    // Total/Jumlah
    html += '<td style="padding: 0.5rem 0.3rem; text-align: center; border: 1px solid rgba(255,255,255,0.15); background: rgba(34, 211, 238, 0.15); font-weight: 800; color: var(--cyan-light); font-size: 0.8rem; white-space: nowrap;">' + fmt3(r.total) + '</td>';
    
    html += '</tr>';
  }
  html += '</tbody>';
  html += '</table></div>';
  
  container.innerHTML = html;
}

// ===== INIT =====
document.addEventListener('DOMContentLoaded', function () {
  // Configure page for selected method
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
    // Update step labels for AHP on page load
    updateStepLabels();
  }

  setupMethodParams();
  updateConfigPreview();

  ['num-alternatives', 'num-criteria'].forEach(function (id) {
    document.getElementById(id).addEventListener('input', updateConfigPreview);
    document.getElementById(id).addEventListener('change', updateConfigPreview);
  });
});
