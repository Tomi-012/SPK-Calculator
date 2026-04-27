/**
 * SPK Calculator — methods/smart.js
 * Metode: SMART (Simple Multi-Attribute Rating Technique)
 * -------------------------------------------
 * Bergantung pada (dari app.js):
 *   - state, getCommonData(), getColMaxMin()
 *   - R4(), R3(), fmt(), fmt3(), escapeHtml()
 *   - renderBanner(), renderOriginalMatrix(), renderNormMatrix(), renderRanking()
 *   - ICON_CALC
 */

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
  document.getElementById('results-table-container').innerHTML = html;
}
