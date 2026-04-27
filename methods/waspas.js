/**
 * SPK Calculator — methods/waspas.js
 * Metode: WASPAS (Weighted Aggregated Sum Product Assessment)
 * -------------------------------------------
 * Bergantung pada (dari app.js):
 *   - state, getCommonData(), getColMaxMin()
 *   - R4(), R3(), fmt(), fmt3(), escapeHtml()
 *   - renderBanner(), renderOriginalMatrix(), renderNormMatrix(), renderGenericTable(), renderRanking()
 *   - ICON_CALC
 */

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
  document.getElementById('results-table-container').innerHTML = html;
}
