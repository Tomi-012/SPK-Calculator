/**
 * SPK Calculator — methods/ahp.js
 * Metode: AHP (Analytical Hierarchy Process)
 * -------------------------------------------
 * Bergantung pada (dari app.js):
 *   - state, escapeHtml()
 *   - R4(), R3(), fmt(), fmt3()
 *   - goToStep(), onCritNameChange(), setType()
 *   - ICON_TABLE, ICON_SCALE, ICON_CALC, ICON_CHART
 */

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
    '<p style="font-size:0.75rem;color:var(--text-secondary);margin-bottom:1rem;">Skala Saaty: 1 = sama penting | 3 = sedikit lebih penting | 5 = lebih penting | 7 = sangat lebih penting | 9 = mutlak lebih penting<br/>1/3\u20131/9 = kebalikannya</p>' +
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
  var sumBarisHeader = '<tr><th></th>';
  for (var j = 0; j < nc; j++) sumBarisHeader += '<th>K' + (j + 1) + '</th>';
  sumBarisHeader += '<th>Jumlah</th></tr>';

  var sumBarisRows = '';
  var totalJumlah = 0;
  for (var i = 0; i < nc; i++) {
    var rowSum = 0;
    var rowCells = '';
    for (var j = 0; j < nc; j++) {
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
  var jumlahPerBarisArr = [];

  var konsHeader =
    '<tr><th>Kriteria</th><th>Jumlah Per Baris</th><th>Prioritas</th><th>Jumlah</th></tr>';
  var konsRows = '';
  var totalJumlahKons = 0;
  for (var i = 0; i < nc; i++) {
    var jumlahPerkalian = 0;
    for (var j = 0; j < nc; j++) {
      jumlahPerkalian += R3(state.ahpMatrix[i][j] * priorities[j]);
    }
    jumlahPerBarisArr[i] = jumlahPerkalian;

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

// ===== AHP SUBKRITERIA DENGAN RANGE =====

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
    
    renderSubKriteriaRanges();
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

function renderSubKriteriaRanges() {
  var container = document.getElementById('subkriteria-range-content');
  
  // Calculate subkriteria priorities from Step 2 (Priority / Max Priority)
  var maxPriority = 0;
  for (var j = 0; j < state.numCrit; j++) {
    if (state.ahpPriorities[j] > maxPriority) {
      maxPriority = state.ahpPriorities[j];
    }
  }
  
  // Prioritas SubKriteria untuk SETIAP RANGE (sama untuk semua kriteria)
  var rangePriorities = [];
  for (var j = 0; j < state.numCrit; j++) {
    rangePriorities.push(R4(state.ahpPriorities[j] / maxPriority));
  }
  
  var html = '<div class="result-table-wrapper" style="overflow-x: auto; -webkit-overflow-scrolling: touch; margin-bottom: 1rem;">';
  html += '<table class="result-table" style="width: 100%; border-collapse: collapse; font-size: 0.75rem; min-width: 700px;">';
  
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
  
  for (var j = 0; j < state.numCrit; j++) {
    var isEven = j % 2 === 0;
    
    html += '<tr style="' + (isEven ? 'background: rgba(255,255,255,0.03);' : '') + '">';
    
    html += '<td style="padding: 0.75rem 0.5rem; text-align: left; border: 1px solid rgba(255,255,255,0.15); font-weight: 700; color: var(--text-primary); vertical-align: top; white-space: nowrap;">';
    html += escapeHtml(state.criteria[j].name);
    html += '</td>';
    
    // 4 ranges - PRIORITAS PER KOLOM (SAMA untuk semua kriteria di setiap range)
    for (var r = 0; r < 4; r++) {
      html += '<td style="padding: 0.75rem 0.5rem; border: 1px solid rgba(255,255,255,0.15); vertical-align: top; white-space: nowrap;">';
      
      html += '<input type="text" id="subkriteria-range-' + j + '-' + r + '" class="form-input" required ';
      html += 'placeholder="R' + (r+1) + '" style="width: 100%; font-size: 0.65rem; padding: 0.35rem; margin-bottom: 0.4rem; box-sizing: border-box; background: rgba(0,0,0,0.3); border: 1px solid rgba(255,255,255,0.15); border-radius: var(--radius-sm); color: var(--text-primary); min-width: 90px;">';
      
      // Priority display - SAME FOR ALL CRITERIA IN THIS RANGE COLUMN
      html += '<div style="font-size: 0.65rem; line-height: 1.3; white-space: nowrap;">';
      html += '<span style="color: var(--text-muted);">Prior:</span> ';
      html += '<span style="font-weight: 700; color: var(--cyan); font-size: 0.7rem;">' + fmt3(rangePriorities[r]) + '</span>';
      html += '</div>';
      
      html += '</td>';
    }
    
    html += '</tr>';
  }
  
  html += '</tbody></table></div>';
  
  html += '<div style="margin-top: 1rem; padding: 1rem; background: rgba(34, 211, 238, 0.1); border: 1px solid rgba(34, 211, 238, 0.3); border-radius: var(--radius-md);">';
  html += '<p style="font-size: 0.75rem; color: var(--text-secondary); margin: 0; line-height: 1.4;">';
  html += '<strong style="color: var(--cyan-light);">\u26A0\uFE0F Semua range wajib diisi!</strong><br>';
  html += '<strong style="color: var(--purple-light);">\u2139\uFE0F Prioritas SubKriteria</strong> otomatis dari Step 2 per kolom Range';
  html += '</p></div>';
  
  container.innerHTML = html;
  
  // Render priorities preview
  var previewContainer = document.getElementById('ahp-priorities-preview');
  var previewHtml = '<div class="result-table-wrapper" style="margin: 0; overflow-x: auto;">';
  previewHtml += '<table class="result-table" style="width: 100%; border-collapse: collapse; font-size: 0.75rem;">';
  previewHtml += '<thead><tr style="background: rgba(139, 92, 246, 0.2);">';
  previewHtml += '<th style="padding: 0.75rem 0.5rem; text-align: center; border: 1px solid rgba(255,255,255,0.15); color: var(--purple-light); font-weight: 700;">Kriteria</th>';
  previewHtml += '<th style="padding: 0.75rem 0.5rem; text-align: center; border: 1px solid rgba(255,255,255,0.15); color: var(--purple-light); font-weight: 700;">Prioritas</th>';
  previewHtml += '<th style="padding: 0.75rem 0.5rem; text-align: center; border: 1px solid rgba(255,255,255,0.15); color: var(--cyan-light); font-weight: 800;">Prioritas SubKriteria</th>';
  previewHtml += '</tr></thead><tbody>';
  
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

window.updateRangePriorityDisplay = function(input) {
  var display = input.parentElement.querySelector('.priority-display');
  var val = parseFloat(input.value) || 0;
  display.textContent = fmt3(val);
};

window.goToAHPSubKriteriaData = function() {
  try {
    // This function is no longer used
  } catch (e) {
    console.error('Error:', e);
  }
  return false;
};

function renderAlternativesInput() {
  var container = document.getElementById('alternatives-container');
  container.innerHTML = '';
  
  var html = '<div class="result-table-wrapper" style="overflow-x: auto; -webkit-overflow-scrolling: touch; margin-top: 1rem;">';
  html += '<table class="result-table" style="width: 100%; border-collapse: collapse; font-size: 0.7rem; min-width: 500px;" id="alternatives-table">';
  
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
  
  for (var i = 0; i < state.numAlt; i++) {
    html += createAlternativeRow(i);
  }
  
  html += '</tbody></table></div>';
  
  container.innerHTML = html;
}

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

window.removeAlternativeRow = function(btn) {
  var tbody = document.getElementById('alternatives-table-body');
  var rows = tbody.querySelectorAll('.alternative-row');
  if (rows.length > 1) {
    btn.closest('.alternative-row').remove();
    tbody.querySelectorAll('.alt-no').forEach(function(input, i) {
      input.value = i + 1;
    });
  }
};

function matchRange(value, ranges) {
  var idx = matchRangeIndex(value, ranges);
  return ranges[idx].priority;
}

function matchRangeIndex(value, ranges) {
  for (var r = 0; r < ranges.length; r++) {
    var condition = ranges[r].condition;
    if (!condition || condition.trim() === '') continue;
    
    var cond = condition.trim().toLowerCase();
    
    if (/^\d+(\.\d+)?$/.test(cond)) {
      if (Math.abs(value - parseFloat(cond)) < 0.01) {
        return r;
      }
    }
    
    var rangeMatch = cond.match(/^([\d,\.]+)\s*-\s*([\d,\.]+)$/);
    if (rangeMatch) {
      var min = parseFloat(rangeMatch[1].replace(',', '.'));
      var max = parseFloat(rangeMatch[2].replace(',', '.'));
      if (value >= min && value <= max) {
        return r;
      }
    }
    
    var gtMatch = cond.match(/^>\s*(\d+(\.\d+)?)$/);
    if (gtMatch && value > parseFloat(gtMatch[1])) {
      return r;
    }
    
    var ltMatch = cond.match(/^<\s*(\d+(\.\d+)?)$/);
    if (ltMatch && value < parseFloat(ltMatch[1])) {
      return r;
    }
    
    var geMatch = cond.match(/^>=\s*(\d+(\.\d+)?)$/);
    if (geMatch && value >= parseFloat(geMatch[1])) {
      return r;
    }
    
    var leMatch = cond.match(/^<=\s*(\d+(\.\d+)?)$/);
    if (leMatch && value <= parseFloat(leMatch[1])) {
      return r;
    }
  }
  
  return ranges.length - 1;
}

window.calculateAHPFinal = function() {
  try {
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
            priority: 0
          };
        }
      }
    }
    
    if (hasEmptyRange) {
      alert('\u26A0\uFE0F Semua range wajib diisi!\n\nMasih ada ' + emptyFieldCount + ' field kondisi range yang kosong.');
      return false;
    }
    
    // Calculate max priority from Step 2
    var maxPriority = 0;
    for (var j = 0; j < state.numCrit; j++) {
      if (state.ahpPriorities[j] > maxPriority) {
        maxPriority = state.ahpPriorities[j];
      }
    }
    
    // Prioritas SubKriteria PER RANGE COLUMN (same for all criteria)
    var rangePriorities = [];
    for (var r = 0; r < 4; r++) {
      rangePriorities.push(R4(state.ahpPriorities[r] / maxPriority));
    }
    
    // Set priorities for each range
    for (var j = 0; j < state.numCrit; j++) {
      for (var r = 0; r < 4; r++) {
        state.ahpSubKriteriaRanges[j].ranges[r].priority = R4(rangePriorities[r] * state.ahpPriorities[j]);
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
    
    results.sort(function(a, b) { return b.total - a.total; });
    for (var i = 0; i < results.length; i++) {
      results[i].rank = i + 1;
    }
    
    renderFinalResults(results);
    
    goToStep(4);
    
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
        }
      }
    }
    
    if (hasEmptyRange) {
      alert('\u26A0\uFE0F Semua range wajib diisi!\n\nMasih ada ' + emptyFieldCount + ' field kondisi range yang kosong.');
      return false;
    }
    
    var maxPriority = 0;
    for (var j = 0; j < state.numCrit; j++) {
      if (state.ahpPriorities[j] > maxPriority) {
        maxPriority = state.ahpPriorities[j];
      }
    }
    
    var rangePriorities = [1, 0.466, 0.263, 0.093];
    
    for (var j = 0; j < state.numCrit; j++) {
      var subKritPriority = state.ahpPriorities[j] / maxPriority;
      for (var r = 0; r < 4; r++) {
        state.ahpSubKriteriaRanges[j].ranges[r].priority = R4(rangePriorities[r] * subKritPriority);
      }
    }
    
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
    
    results.sort(function(a, b) { return b.total - a.total; });
    for (var i = 0; i < results.length; i++) {
      results[i].rank = i + 1;
    }
    
    renderFinalResults(results);
    
    goToStep(4);
    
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

function renderFinalResults(results) {
  var container = document.getElementById('results-table-container');
  
  var html = '<div class="result-table-wrapper" style="overflow-x: auto; -webkit-overflow-scrolling: touch; margin: 1rem 0;">';
  html += '<table class="result-table" style="width: 100%; border-collapse: collapse; font-size: 0.7rem; min-width: 650px;">';
  
  html += '<thead>';
  html += '<tr style="background: rgba(139, 92, 246, 0.2);">';
  html += '<th rowspan="2" style="padding: 0.5rem 0.3rem; text-align: center; border: 1px solid rgba(255,255,255,0.15); color: var(--purple-light); font-weight: 800; white-space: nowrap;">Rank</th>';
  html += '<th rowspan="2" style="padding: 0.5rem 0.3rem; text-align: center; border: 1px solid rgba(255,255,255,0.15); color: var(--purple-light); font-weight: 700; white-space: nowrap;">No</th>';
  html += '<th rowspan="2" style="padding: 0.5rem 0.3rem; text-align: left; border: 1px solid rgba(255,255,255,0.15); color: var(--purple-light); font-weight: 700; white-space: nowrap;">Nama</th>';
  
  for (var j = 0; j < state.numCrit; j++) {
    html += '<th colspan="2" style="padding: 0.5rem 0.2rem; text-align: center; border: 1px solid rgba(255,255,255,0.15); color: var(--purple-light); font-weight: 700; white-space: nowrap;">';
    var shortName = state.criteria[j].name.length > 12 ? state.criteria[j].name.substring(0, 12) + '..' : state.criteria[j].name;
    html += shortName;
    html += '</th>';
  }
  
  html += '<th rowspan="2" style="padding: 0.5rem 0.3rem; text-align: center; border: 1px solid rgba(255,255,255,0.15); background: rgba(34, 211, 238, 0.2); color: var(--cyan-light); font-weight: 800; font-size: 0.75rem; white-space: nowrap;">Jumlah</th>';
  html += '</tr>';
  
  html += '<tr style="background: rgba(139, 92, 246, 0.15);">';
  for (var j = 0; j < state.numCrit; j++) {
    html += '<th style="padding: 0.3rem 0.15rem; text-align: center; border: 1px solid rgba(255,255,255,0.15); color: var(--text-secondary); font-weight: 600; font-size: 0.6rem; white-space: nowrap;">Nilai</th>';
    html += '<th style="padding: 0.3rem 0.15rem; text-align: center; border: 1px solid rgba(255,255,255,0.15); color: var(--text-secondary); font-weight: 600; font-size: 0.6rem; white-space: nowrap;">Hitungan</th>';
  }
  html += '</tr>';
  html += '</thead>';
  
  html += '<tbody>';
  for (var i = 0; i < results.length; i++) {
    var r = results[i];
    var isEven = i % 2 === 0;
    
    var rankBg = r.rank === 1 ? 'rgba(234, 179, 8, 0.3)' : r.rank === 2 ? 'rgba(148, 163, 184, 0.3)' : r.rank === 3 ? 'rgba(239, 68, 68, 0.3)' : 'transparent';
    var rankColor = r.rank === 1 ? '#fbbf24' : r.rank === 2 ? '#94a3b8' : r.rank === 3 ? '#ef4444' : 'var(--text-primary)';
    
    html += '<tr style="' + (isEven ? 'background: rgba(255,255,255,0.03);' : '') + '">';
    
    html += '<td style="padding: 0.5rem 0.3rem; text-align: center; border: 1px solid rgba(255,255,255,0.15);">';
    html += '<span style="display: inline-block; padding: 0.2rem 0.5rem; border-radius: var(--radius-sm); font-weight: 800; font-size: 0.7rem; background: ' + rankBg + '; color: ' + rankColor + ';">#' + r.rank + '</span>';
    html += '</td>';
    
    html += '<td style="padding: 0.5rem 0.3rem; text-align: center; border: 1px solid rgba(255,255,255,0.15); font-weight: 700; white-space: nowrap;">' + r.no + '</td>';
    
    html += '<td style="padding: 0.5rem 0.3rem; text-align: left; border: 1px solid rgba(255,255,255,0.15); font-weight: 700; color: var(--text-primary); white-space: nowrap; max-width: 150px; overflow: hidden; text-overflow: ellipsis;">' + escapeHtml(r.name) + '</td>';
    
    for (var j = 0; j < r.details.length; j++) {
      var d = r.details[j];
      html += '<td style="padding: 0.3rem 0.15rem; text-align: center; border: 1px solid rgba(255,255,255,0.15); font-weight: 700; color: var(--text-primary); white-space: nowrap;">' + fmt3(d.result) + '</td>';
      html += '<td style="padding: 0.3rem 0.15rem; text-align: center; border: 1px solid rgba(255,255,255,0.15); font-family: \'JetBrains Mono\', monospace; font-size: 0.55rem; color: var(--text-muted); white-space: nowrap;">';
      html += fmt3(d.matchedPriority / state.ahpPriorities[j]) + '\u00D7' + fmt3(state.ahpPriorities[j]) + '=' + fmt3(d.result);
      html += '</td>';
    }
    
    html += '<td style="padding: 0.5rem 0.3rem; text-align: center; border: 1px solid rgba(255,255,255,0.15); background: rgba(34, 211, 238, 0.15); font-weight: 800; color: var(--cyan-light); font-size: 0.8rem; white-space: nowrap;">' + fmt3(r.total) + '</td>';
    
    html += '</tr>';
  }
  html += '</tbody>';
  html += '</table></div>';
  
  container.innerHTML = html;
}
