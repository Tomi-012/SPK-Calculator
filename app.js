/**
 * SPK-SAW — app.js
 * Sistem Pendukung Keputusan | Simple Additive Weighting
 * -------------------------------------------------------
 * Fitur:
 *  - 4 langkah UI wizardstep
 *  - Auto-detect Cost/Benefit menggunakan Gemini AI API
 *  - Validasi total bobot = 1.0000
 *  - Perhitungan SAW lengkap dengan log detail
 *  - Tampilan ranking akhir dengan pemenang
 */

// ===== GEMINI API CONFIG =====
const GEMINI_API_KEY = 'AIzaSyCAGsLjlxhHMmXMoST_7GEbIxx3W5uPeqc';
const GEMINI_API_URL = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent';

// ===== STATE =====
let state = {
  numAlt: 3,
  numCrit: 3,
  currentStep: 1,
  criteria: [],   // [{ label, name, type, weight }]
  matrix: [],     // [row][col]
  precisionMode: 'manual'
};

// Cache for detected types to avoid repeated API calls
const typeDetectionCache = {};

// Debounce timer for API calls
let debounceTimer = null;

// ===== PRECISION MODE =====
function setPrecision(mode) {
  state.precisionMode = mode;
  document.getElementById('prec-manual').className = 'type-btn' + (mode === 'manual' ? ' active-benefit' : '');
  document.getElementById('prec-max').className = 'type-btn' + (mode === 'max' ? ' active-benefit' : '');
}

// ===== GEMINI API DETECTION =====
async function detectTypeWithGemini(name) {
  // Check cache first
  const cacheKey = name.toLowerCase().trim();
  if (typeDetectionCache[cacheKey]) {
    return typeDetectionCache[cacheKey];
  }

  try {
    const prompt = `Kamu adalah ahli dalam metode SAW (Simple Additive Weighting) untuk sistem pendukung keputusan.

Tugas: Tentukan apakah kriteria berikut adalah "cost" atau "benefit".

Definisi:
- COST: Kriteria yang nilainya lebih kecil lebih baik (misal: harga, biaya, jarak, waktu, risiko)
- BENEFIT: Kriteria yang nilainya lebih besar lebih baik (misal: kualitas, kecepatan, kepuasan, keamanan)

Nama kriteria: "${name}"

Jawab HANYA dengan satu kata: "cost" atau "benefit". Jangan ada penjelasan lain.`;

    const response = await fetch(`${GEMINI_API_URL}?key=${GEMINI_API_KEY}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        contents: [{
          parts: [{
            text: prompt
          }]
        }],
        generationConfig: {
          temperature: 0.1,
          maxOutputTokens: 10,
        }
      })
    });

    if (!response.ok) {
      throw new Error(`API Error: ${response.status}`);
    }

    const data = await response.json();
    const resultText = data.candidates?.[0]?.content?.parts?.[0]?.text?.toLowerCase().trim() || '';
    
    // Parse result
    let detectedType = 'benefit'; // default
    if (resultText.includes('cost')) {
      detectedType = 'cost';
    } else if (resultText.includes('benefit')) {
      detectedType = 'benefit';
    }

    // Cache the result
    typeDetectionCache[cacheKey] = detectedType;
    
    return detectedType;
  } catch (error) {
    console.warn('Gemini API error, using fallback detection:', error.message);
    // Fallback to simple keyword detection
    return detectTypeFallback(name);
  }
}

// ===== FALLBACK DETECTION (when API fails) =====
function detectTypeFallback(name) {
  const lower = name.toLowerCase();
  
  const costKeywords = [
    'harga', 'biaya', 'jarak', 'waktu', 'pengeluaran', 'ongkos', 'tarif',
    'kerusakan', 'rugi', 'kerugian', 'hutang', 'kredit', 'cacat',
    'risiko', 'resiko', 'susut', 'penyusutan', 'kriminalitas', 'macet',
    'kemacetan', 'bunga', 'pajak', 'denda', 'kekurangan', 'keluhan',
    'komplain', 'keterlambatan', 'lambat', 'cicilan'
  ];

  const benefitKeywords = [
    'kualitas', 'kapasitas', 'layanan', 'stok', 'nilai', 'skor', 'performa', 
    'rating', 'kecepatan', 'kepuasan', 'laba', 'keuntungan', 'untung', 
    'pendapatan', 'penghasilan', 'gaji', 'fasilitas', 'pengalaman', 
    'garansi', 'prestasi', 'keamanan', 'kenyamanan', 'omset', 'omzet', 
    'keindahan', 'estetika', 'ketahanan', 'awet', 'akreditasi', 'kesehatan', 
    'reputasi', 'kepercayaan', 'bonus', 'diskon', 'potongan'
  ];

  if (costKeywords.some(k => lower.includes(k))) return 'cost';
  if (benefitKeywords.some(k => lower.includes(k))) return 'benefit';
  return 'benefit'; // default
}

// ===== LEGACY SYNC DETECTION (for immediate use) =====
function detectType(name) {
  return detectTypeFallback(name);
}

// ===== STEP NAVIGATION =====
function goToStep(targetStep) {
  if (targetStep === 2) {
    const na = parseInt(document.getElementById('num-alternatives').value);
    const nc = parseInt(document.getElementById('num-criteria').value);
    if (na < 2 || na > 20 || nc < 2 || nc > 15) {
      alert('Jumlah alternatif harus 2–20 dan kriteria 2–15.');
      return;
    }
    state.numAlt  = na;
    state.numCrit = nc;
    buildCriteriaTable();
  }

  if (targetStep === 3) {
    if (!collectCriteriaData()) return;
    buildMatrixTable();
  }

  if (targetStep === 4) {
    if (!collectMatrixData()) return;
  }

  // Update indicator
  for (let s = 1; s <= 4; s++) {
    const el = document.getElementById(`step-indicator-${s}`);
    const panel = document.getElementById(`step-${s}`);
    el.classList.remove('active', 'completed');
    panel.classList.remove('active');

    if (s < targetStep)  el.classList.add('completed');
    if (s === targetStep) { el.classList.add('active'); panel.classList.add('active'); }

    if (s < 4) {
      const line = document.getElementById(`step-line-${s}`);
      line.classList.toggle('completed', s < targetStep);
    }
  }

  state.currentStep = targetStep;
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ===== NUMBER ADJUST =====
function adjustNum(id, delta) {
  const el = document.getElementById(id);
  let val = parseInt(el.value) + delta;
  const min = parseInt(el.min);
  const max = parseInt(el.max);
  val = Math.max(min, Math.min(max, val));
  el.value = val;
  updateConfigPreview();
}

// ===== CONFIG PREVIEW =====
function updateConfigPreview() {
  const na = parseInt(document.getElementById('num-alternatives').value) || 0;
  const nc = parseInt(document.getElementById('num-criteria').value) || 0;
  const container = document.getElementById('preview-chips');
  let html = '';

  for (let i = 1; i <= na; i++) html += `<span class="chip chip-alt">A${i}</span>`;
  for (let j = 1; j <= nc; j++) html += `<span class="chip chip-crit">C${j}</span>`;
  container.innerHTML = html;
}

// ===== GENERATE RANDOM WEIGHTS =====
function generateRandomWeights(nc) {
  // Generate random numbers
  let randomNumbers = [];
  for (let i = 0; i < nc; i++) {
    randomNumbers.push(Math.random() * 10 + 1); // Random between 1-11 to avoid too small values
  }
  
  // Calculate sum
  const sum = randomNumbers.reduce((a, b) => a + b, 0);
  
  // Normalize to sum = 1 and round to 4 decimal places
  let weights = randomNumbers.map(n => Math.round((n / sum) * 10000) / 10000);
  
  // Fix rounding errors - adjust the last element to make sum exactly 1
  const currentSum = weights.reduce((a, b) => a + b, 0);
  const diff = Math.round((1.0 - currentSum) * 10000) / 10000;
  
  if (diff !== 0) {
    // Find the index with the largest weight to adjust
    let maxIdx = 0;
    for (let i = 1; i < weights.length; i++) {
      if (weights[i] > weights[maxIdx]) maxIdx = i;
    }
    weights[maxIdx] = Math.round((weights[maxIdx] + diff) * 10000) / 10000;
  }
  
  // Ensure no negative or zero weights
  weights = weights.map(w => Math.max(0.0001, w));
  
  // Final adjustment to ensure exactly 1.0000
  const finalSum = weights.reduce((a, b) => a + b, 0);
  if (Math.abs(finalSum - 1.0) > 0.0001) {
    const finalDiff = Math.round((1.0 - finalSum) * 10000) / 10000;
    weights[0] = Math.round((weights[0] + finalDiff) * 10000) / 10000;
  }
  
  return weights;
}

// ===== BUILD CRITERIA TABLE =====
function buildCriteriaTable() {
  const na = state.numAlt;
  const nc = state.numCrit;

  // Preserve existing criteria if possible
  const oldCriteria = state.criteria.slice();
  state.criteria = [];

  // Generate random weights that sum to 1
  let defaultWeights = generateRandomWeights(nc);

  for (let j = 0; j < nc; j++) {
    const old = oldCriteria[j] || {};
    
    // Auto fill if empty
    let w = old.weight;
    if (w === undefined || w === '') {
      w = defaultWeights[j];
    }

    state.criteria.push({
      label:  `C${j + 1}`,
      name:   old.name   || '',
      type:   old.type   || 'benefit',
      weight: w,
    });
  }

  let rows = '';
  for (let j = 0; j < nc; j++) {
    const c = state.criteria[j];
    rows += `
      <tr>
        <td><span class="label-crit">${c.label}</span></td>
        <td>
          <input
            type="text"
            class="form-input"
            id="crit-name-${j}"
            placeholder="Nama Kriteria (contoh: Harga, Kualitas)"
            value="${escapeHtml(c.name)}"
            oninput="onCritNameChange(${j})"
            autocomplete="off"
          />
        </td>
        <td>
          <div class="type-toggle" id="type-toggle-${j}">
            <button
              class="type-btn ${c.type === 'cost' ? 'active-cost' : ''}"
              id="type-cost-${j}"
              onclick="setType(${j}, 'cost')"
              title="Cost: nilai lebih kecil → lebih baik"
            >Cost</button>
            <button
              class="type-btn ${c.type === 'benefit' ? 'active-benefit' : ''}"
              id="type-benefit-${j}"
              onclick="setType(${j}, 'benefit')"
              title="Benefit: nilai lebih besar → lebih baik"
            >Benefit</button>
          </div>
        </td>
        <td>
          <input
            type="number"
            class="form-input"
            id="crit-weight-${j}"
            placeholder="0.0"
            value="${c.weight}"
            step="0.001"
            min="0"
            max="1"
            oninput="updateWeightValidator()"
            style="max-width:110px;"
          />
        </td>
      </tr>`;
  }

  document.getElementById('criteria-table-wrapper').innerHTML = `
    <table class="criteria-table">
      <thead>
        <tr>
          <th style="width:60px">ID</th>
          <th>Nama Kriteria</th>
          <th style="width:160px">Sifat</th>
          <th style="width:130px">Bobot (w)</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>`;

  updateWeightValidator();
}

function onCritNameChange(j) {
  const nameEl = document.getElementById(`crit-name-${j}`);
  const name = nameEl.value.trim();
  state.criteria[j].name = name;

  if (name) {
    // Show loading state on the toggle buttons
    const costBtn = document.getElementById(`type-cost-${j}`);
    const benefitBtn = document.getElementById(`type-benefit-${j}`);
    
    // Add loading indicator
    costBtn.innerHTML = '<span class="loading-dots">...</span>';
    benefitBtn.innerHTML = '<span class="loading-dots">...</span>';
    costBtn.disabled = true;
    benefitBtn.disabled = true;

    // Debounce the API call
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(async () => {
      try {
        const detected = await detectTypeWithGemini(name);
        setType(j, detected);
      } catch (error) {
        console.error('Detection error:', error);
        setType(j, 'benefit'); // fallback
      } finally {
        // Remove loading state
        costBtn.innerHTML = 'Cost';
        benefitBtn.innerHTML = 'Benefit';
        costBtn.disabled = false;
        benefitBtn.disabled = false;
      }
    }, 500); // 500ms debounce
  }
}

function setType(j, type) {
  state.criteria[j].type = type;
  const costBtn = document.getElementById(`type-cost-${j}`);
  const benefitBtn = document.getElementById(`type-benefit-${j}`);
  
  // Reset button text and state
  costBtn.innerHTML = 'Cost';
  benefitBtn.innerHTML = 'Benefit';
  costBtn.disabled = false;
  benefitBtn.disabled = false;
  
  costBtn.className = 'type-btn' + (type === 'cost' ? ' active-cost' : '');
  benefitBtn.className = 'type-btn' + (type === 'benefit' ? ' active-benefit' : '');
}

// ===== WEIGHT VALIDATOR =====
function updateWeightValidator() {
  let total = 0;
  const nc = state.numCrit;
  for (let j = 0; j < nc; j++) {
    const val = parseFloat(document.getElementById(`crit-weight-${j}`)?.value) || 0;
    total += val;
  }
  total = Math.round(total * 10000) / 10000;

  const totalEl  = document.getElementById('wv-total');
  const barEl    = document.getElementById('wv-bar');
  const statusEl = document.getElementById('wv-status');
  const btnNext  = document.getElementById('btn-to-step3');

  totalEl.textContent = total.toFixed(4);

  const pct = Math.min(total * 100, 110);
  barEl.style.width = pct + '%';

  const exact = Math.abs(total - 1.0) < 0.0001;
  const over  = total > 1.0001;

  barEl.classList.toggle('exact', exact);
  barEl.classList.toggle('over', over);

  statusEl.classList.remove('ok', 'err', 'warn');
  if (exact) {
    statusEl.textContent = '✓ Total bobot valid! Anda dapat melanjutkan.';
    statusEl.classList.add('ok');
    btnNext.disabled = false;
  } else if (over) {
    statusEl.textContent = `⚠ Total melebihi 1.0 (lebih ${(total - 1).toFixed(4)}). Kurangi bobot.`;
    statusEl.classList.add('warn');
    btnNext.disabled = true;
  } else {
    statusEl.textContent = `✗ Kurang ${(1 - total).toFixed(4)} lagi untuk mencapai total 1.0.`;
    statusEl.classList.add('err');
    btnNext.disabled = true;
  }
}

// ===== AUTO DISTRIBUTE WEIGHTS =====
function autoDistributeWeights() {
  const nc = state.numCrit;
  
  // Generate random weights that sum to exactly 1
  const randomWeights = generateRandomWeights(nc);

  for (let j = 0; j < nc; j++) {
    document.getElementById(`crit-weight-${j}`).value = randomWeights[j];
  }
  updateWeightValidator();
}

// ===== COLLECT CRITERIA DATA =====
function collectCriteriaData() {
  const nc = state.numCrit;
  for (let j = 0; j < nc; j++) {
    const name = document.getElementById(`crit-name-${j}`).value.trim();
    const weight = parseFloat(document.getElementById(`crit-weight-${j}`).value);
    if (!name) {
      alert(`Nama kriteria C${j+1} belum diisi.`);
      return false;
    }
    if (isNaN(weight) || weight <= 0) {
      alert(`Bobot C${j+1} tidak valid.`);
      return false;
    }
    state.criteria[j].name   = name;
    state.criteria[j].weight = weight;
  }

  // Recheck total
  const total = state.criteria.reduce((s, c) => s + c.weight, 0);
  if (Math.abs(total - 1.0) > 0.0001) {
    alert(`Total bobot = ${total.toFixed(4)}. Harus tepat 1.0000!`);
    return false;
  }
  return true;
}

// ===== BUILD MATRIX TABLE =====
function buildMatrixTable() {
  const na = state.numAlt;
  const nc = state.numCrit;

  // Preserve old matrix values
  const oldMatrix = state.matrix;
  state.matrix = [];
  for (let i = 0; i < na; i++) {
    state.matrix[i] = [];
    for (let j = 0; j < nc; j++) {
      state.matrix[i][j] = (oldMatrix[i] && oldMatrix[i][j] !== undefined) ? oldMatrix[i][j] : '';
    }
  }

  // Header
  let header = '<tr><th>Alternatif</th>';
  for (let j = 0; j < nc; j++) {
    const c = state.criteria[j];
    header += `<th>
      ${escapeHtml(c.label)}: ${escapeHtml(c.name)}
      <br/>
      <span class="type-badge ${c.type}">${c.type.toUpperCase()}</span>
      <span style="font-size:0.7rem;color:var(--text-muted);font-weight:400;"> w=${c.weight.toFixed(4)}</span>
    </th>`;
  }
  header += '</tr>';

  // Rows
  let rows = '';
  for (let i = 0; i < na; i++) {
    rows += `<tr><td><span class="label-alt">A${i+1}</span></td>`;
    for (let j = 0; j < nc; j++) {
      const val = state.matrix[i][j];
      rows += `<td>
        <input
          type="number"
          class="form-input"
          id="m-${i}-${j}"
          placeholder="0"
          value="${val}"
          step="any"
          min="0"
          oninput="state.matrix[${i}][${j}]=this.value"
        />
      </td>`;
    }
    rows += '</tr>';
  }

  document.getElementById('matrix-table-wrapper').innerHTML = `
    <div class="table-scroll-wrapper">
      <table class="decision-table">
        <thead>${header}</thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;
}

// ===== COLLECT MATRIX DATA =====
function collectMatrixData() {
  const na = state.numAlt;
  const nc = state.numCrit;
  for (let i = 0; i < na; i++) {
    for (let j = 0; j < nc; j++) {
      const val = parseFloat(document.getElementById(`m-${i}-${j}`).value);
      if (isNaN(val) || val < 0) {
        alert(`Nilai A${i+1}-${state.criteria[j].label} belum diisi atau tidak valid.`);
        return false;
      }
      state.matrix[i][j] = val;
    }
  }
  return true;
}

// ===== SAW CALCULATION ENGINE =====
function calculateSAW() {
  if (!collectMatrixData()) return;

  const na   = state.numAlt;
  const nc   = state.numCrit;
  const crit = state.criteria;
  const mat  = state.matrix;

  // Step 1: Find min/max per column
  const colMax = [], colMin = [];
  for (let j = 0; j < nc; j++) {
    const colVals = mat.map(row => row[j]);
    colMax[j] = Math.max(...colVals);
    colMin[j] = Math.min(...colVals);
  }

  // Step 2: Normalize matrix R
  const R = [];
  for (let i = 0; i < na; i++) {
    R[i] = [];
    for (let j = 0; j < nc; j++) {
      const x = mat[i][j];
      if (crit[j].type === 'benefit') {
        R[i][j] = colMax[j] !== 0 ? x / colMax[j] : 0;
      } else {
        R[i][j] = x !== 0 ? colMin[j] / x : 0;
      }
      
      // Jika mode presisi manual, potong (truncate) batas 4 desimal persis
      if (state.precisionMode === 'manual') {
        R[i][j] = Math.floor(R[i][j] * 10000 + 1e-8) / 10000;
      }
    }
  }

  // Step 3: Weighted sum (V)
  const V = [];
  for (let i = 0; i < na; i++) {
    let sum = 0;
    for (let j = 0; j < nc; j++) {
      let rVal = R[i][j];
      let wVal = crit[j].weight;
      let stepVal = rVal * wVal;
      
      if (state.precisionMode === 'manual') {
        stepVal = Math.floor(stepVal * 10000 + 1e-8) / 10000;
      }
      
      sum += stepVal;
    }
    
    if (state.precisionMode === 'manual') {
      V[i] = Math.floor(sum * 10000 + 1e-8) / 10000;
    } else {
      V[i] = sum;
    }
  }

  // Step 4: Rank
  const ranked = V.map((v, i) => ({ alt: `A${i+1}`, score: v, idx: i }))
                   .sort((a, b) => b.score - a.score);

  // Render results
  renderResults({ na, nc, crit, mat, colMax, colMin, R, V, ranked });
  goToStep(4);
}

// ===== RENDER RESULTS =====
function renderResults({ na, nc, crit, mat, colMax, colMin, R, V, ranked }) {
  const winner = ranked[0];
  const area   = document.getElementById('results-area');

  // --- Banner ---
  let html = `
    <div class="result-summary-banner">
      <div class="banner-icon">🏆</div>
      <div>
        <div class="banner-title">Alternatif Terpilih (Nilai Preferensi Tertinggi)</div>
        <div class="banner-alt">${winner.alt}</div>
        <div class="banner-sub">Skor SAW tertinggi: <strong style="color:var(--green-light);font-family:var(--font-mono)">${winner.score.toFixed(4)}</strong></div>
      </div>
    </div>`;

  // --- Section 1: Original Matrix ---
  html += `
    <div class="result-section">
      <div class="result-card">
        <div class="result-title">
          <svg class="icon" width="18" height="18" viewBox="0 0 24 24" fill="none"><rect x="3" y="3" width="18" height="18" rx="2" stroke="currentColor" stroke-width="2"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18" stroke="currentColor" stroke-width="2"/></svg>
          Langkah 1 — Matriks Keputusan Awal (X)
        </div>
        <div class="table-scroll-wrapper">
          <table class="norm-table" style="--cyan-light:var(--amber-light)">
            <thead>
              <tr>
                <th>Alternatif</th>
                ${crit.map((c,j) => `<th>${c.label}<br/><span style="font-size:0.7rem;opacity:0.7">${escapeHtml(c.name)}</span></th>`).join('')}
              </tr>
            </thead>
            <tbody>
              ${Array.from({length: na}, (_,i) => `
                <tr>
                  <td><span class="label-alt">A${i+1}</span></td>
                  ${Array.from({length: nc}, (_,j) => `<td class="norm-value" style="color:var(--amber-light)">${mat[i][j].toFixed(4)}</td>`).join('')}
                </tr>`).join('')}
            </tbody>
            <tfoot>
              <tr>
                <td style="font-size:0.72rem;color:var(--text-muted);font-weight:600">MAX</td>
                ${colMax.map((v,j) => `<td><span class="minmax-chip chip-max">MAX: ${v}</span></td>`).join('')}
              </tr>
              <tr>
                <td style="font-size:0.72rem;color:var(--text-muted);font-weight:600">MIN</td>
                ${colMin.map((v,j) => `<td><span class="minmax-chip chip-min">MIN: ${v}</span></td>`).join('')}
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>`;

  // --- Section 2: Normalization ---
  html += `
    <div class="result-section">
      <div class="result-card">
        <div class="result-title">
          <svg class="icon" width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M22 12h-4l-3 9L9 3l-3 9H2" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
          Langkah 2 — Matriks Normalisasi (R)
        </div>
        <p style="font-size:0.8rem;color:var(--text-secondary);margin-bottom:1rem;">
          Rumus: <code style="background:rgba(255,255,255,0.06);padding:0.2rem 0.5rem;border-radius:4px;font-family:var(--font-mono)">Benefit → r = x / max(x) &nbsp;|&nbsp; Cost → r = min(x) / x</code>
        </p>
        <div class="table-scroll-wrapper">
          <table class="norm-table">
            <thead>
              <tr>
                <th>Alternatif</th>
                ${crit.map((c,j) => `<th>
                  ${c.label}<br/>
                  <span class="type-badge ${c.type}" style="font-size:0.6rem">${c.type}</span>
                </th>`).join('')}
              </tr>
            </thead>
            <tbody>
              ${Array.from({length: na}, (_,i) => `
                <tr>
                  <td><span class="label-alt">A${i+1}</span></td>
                  ${Array.from({length: nc}, (_,j) => {
                    const isMax = crit[j].type === 'benefit' && mat[i][j] === colMax[j];
                    const isMin = crit[j].type === 'cost'    && mat[i][j] === colMin[j];
                    return `<td>
                      <span class="norm-value">${R[i][j].toFixed(4)}</span>
                      ${isMax || isMin ? `<span class="minmax-chip ${isMax?'chip-max':'chip-min'}">${isMax?'MAX':'MIN'}</span>` : ''}
                    </td>`;
                  }).join('')}
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>`;

  // --- Section 3: Calculation Log ---
  const logEntries = Array.from({length: na}, (_,i) => {
    const parts = crit.map((c,j) =>
      `<span class="val-r">${R[i][j].toFixed(4)}</span>&nbsp;<span style="color:var(--text-muted)">×</span>&nbsp;<span class="val-w">${c.weight.toFixed(4)}</span>&nbsp;<span style="color:var(--text-muted);font-size:0.7rem">(${escapeHtml(c.label)})</span>`
    );
    const partSum = crit.map((c,j) => {
      let stepVal = R[i][j] * c.weight;
      if (state.precisionMode === 'manual') {
        stepVal = Math.floor(stepVal * 10000 + 1e-8) / 10000;
      }
      return stepVal.toFixed(4);
    });
    return `
      <div class="log-entry">
        <div class="log-alt">Alternatif A${i+1}</div>
        <div class="log-formula">
          V<sub>A${i+1}</sub> = ${parts.join(`&nbsp;<span class="op-plus">+</span>&nbsp;`)}
        </div>
        <div class="log-formula" style="margin-top:0.4rem;color:var(--text-muted)">
          &nbsp;&nbsp;= ${partSum.join('&nbsp;<span class="op-plus">+</span>&nbsp;')}
        </div>
        <div class="log-result">
          &nbsp;&nbsp;<span class="op-eq">= ${V[i].toFixed(4)}</span>
        </div>
      </div>`;
  });

  html += `
    <div class="result-section">
      <div class="result-card">
        <div class="result-title">
          <svg class="icon" width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M4 6h16M4 12h16M4 18h7" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
          Langkah 3 — Log Detail Perhitungan (V)
        </div>
        <p style="font-size:0.8rem;color:var(--text-secondary);margin-bottom:1rem;">
          Rumus: <code style="background:rgba(255,255,255,0.06);padding:0.2rem 0.5rem;border-radius:4px;font-family:var(--font-mono)">V<sub>i</sub> = Σ (r<sub>ij</sub> × w<sub>j</sub>)</code>
        </p>
        <div class="calc-log">${logEntries.join('')}</div>
      </div>
    </div>`;

  // --- Section 4: Ranking ---
  const rankRows = ranked.map((item, rank) => {
    const isWinner = rank === 0;
    const badgeClass = rank === 0 ? 'rank-1' : rank === 1 ? 'rank-2' : rank === 2 ? 'rank-3' : 'rank-other';
    return `
      <tr class="${isWinner ? 'rank-winner' : ''}">
        <td><span class="rank-badge ${badgeClass}">${rank+1}</span></td>
        <td>
          <span class="label-alt">${item.alt}</span>
          ${isWinner ? '<span class="winner-badge">🏆 Terbaik</span>' : ''}
        </td>
        <td class="rank-score">${item.score.toFixed(4)}</td>
        <td>
          <div style="background:rgba(52,211,153,0.15);border-radius:99px;height:8px;overflow:hidden;min-width:100px;max-width:160px;margin:0 auto">
            <div style="height:100%;border-radius:99px;background:linear-gradient(90deg,var(--green),var(--cyan));width:${(item.score / ranked[0].score * 100).toFixed(1)}%"></div>
          </div>
        </td>
      </tr>`;
  });

  html += `
    <div class="result-section">
      <div class="result-card">
        <div class="result-title">
          <svg class="icon" width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M18 20V10M12 20V4M6 20v-6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
          Langkah 4 — Ranking Akhir (diurutkan tertinggi ke terendah)
        </div>
        <div class="table-scroll-wrapper">
          <table class="ranking-table">
            <thead>
              <tr>
                <th style="width:60px">Rank</th>
                <th>Alternatif</th>
                <th>Nilai Preferensi (V)</th>
                <th>Proporsi</th>
              </tr>
            </thead>
            <tbody>${rankRows.join('')}</tbody>
          </table>
        </div>
      </div>
    </div>`;

  area.innerHTML = html;
}

// ===== RESET =====
function resetApp() {
  state = { numAlt: 3, numCrit: 3, currentStep: 1, criteria: [], matrix: [] };
  document.getElementById('num-alternatives').value = 3;
  document.getElementById('num-criteria').value = 3;
  updateConfigPreview();
  goToStep(1);
  document.getElementById('results-area').innerHTML = '';
}

// ===== UTILITY =====
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ===== INIT =====
document.addEventListener('DOMContentLoaded', () => {
  updateConfigPreview();

  // Listen for config number changes
  ['num-alternatives', 'num-criteria'].forEach(id => {
    document.getElementById(id).addEventListener('input', updateConfigPreview);
    document.getElementById(id).addEventListener('change', updateConfigPreview);
  });
});
