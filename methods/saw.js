/**
 * SPK Calculator — methods/saw.js
 * Metode: SAW (Simple Additive Weighting)
 * -------------------------------------------
 * Bergantung pada (dari app.js):
 *   - state, getCommonData(), getColMaxMin()
 *   - R4(), R3(), fmt(), fmt3(), escapeHtml()
 *   - renderBanner(), renderOriginalMatrix(), renderNormMatrix(), renderRanking()
 *   - ICON_CALC
 */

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
  document.getElementById('results-table-container').innerHTML = html;
}
