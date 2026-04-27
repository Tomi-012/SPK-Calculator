/**
 * SPK Calculator — methods/promethee.js
 * Metode: PROMETHEE (Preference Ranking Organization Method for Enrichment Evaluation)
 * -------------------------------------------
 * Bergantung pada (dari app.js):
 *   - state, getCommonData(), getColMaxMin()
 *   - R4(), R3(), fmt(), fmt3(), escapeHtml()
 *   - renderBanner(), renderOriginalMatrix(), renderGenericTable(), renderRanking()
 *   - ICON_TABLE, ICON_CALC
 */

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
  document.getElementById('results-table-container').innerHTML = html;
}
