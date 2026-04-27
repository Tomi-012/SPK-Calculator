/**
 * SPK Calculator — methods/vikor.js
 * Metode: VIKOR (VIsekriterijumsko KOmpromisno Rangiranje)
 * -------------------------------------------
 * Bergantung pada (dari app.js):
 *   - state, getCommonData(), getColMaxMin()
 *   - R4(), R3(), fmt(), fmt3(), escapeHtml()
 *   - renderBanner(), renderOriginalMatrix(), renderGenericTable(), renderRankingAsc()
 *   - ICON_CHART, ICON_CALC
 */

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
  document.getElementById('results-table-container').innerHTML = html;
}
