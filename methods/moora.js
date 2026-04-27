/**
 * SPK Calculator — methods/moora.js
 * Metode: MOORA (Multi-Objective Optimization on the Basis of Ratio Analysis)
 * -------------------------------------------
 * Bergantung pada (dari app.js):
 *   - state, getCommonData(), getColMaxMin()
 *   - R4(), R3(), fmt(), fmt3(), escapeHtml()
 *   - renderBanner(), renderOriginalMatrix(), renderNormMatrix(), renderGenericTable(), renderRanking()
 *   - ICON_CALC
 */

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
  document.getElementById('results-table-container').innerHTML = html;
}
