/**
 * SPK Calculator — methods/topsis.js
 * Metode: TOPSIS (Technique for Order of Preference by Similarity to Ideal Solution)
 * -------------------------------------------
 * Bergantung pada (dari app.js):
 *   - state, getCommonData(), getColMaxMin()
 *   - R4(), R3(), fmt(), fmt3(), escapeHtml()
 *   - renderBanner(), renderOriginalMatrix(), renderNormMatrix(), renderGenericTable(), renderRanking()
 *   - ICON_PLUS, ICON_CALC
 */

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
  document.getElementById('results-table-container').innerHTML = html;
}
