/**
 * SPK Calculator — methods/electre.js
 * Metode: ELECTRE (Elimination Et Choix Traduisant la Realité)
 * -------------------------------------------
 * Bergantung pada (dari app.js):
 *   - state, getCommonData(), getColMaxMin()
 *   - R4(), R3(), fmt(), fmt3(), escapeHtml()
 *   - renderBanner(), renderOriginalMatrix(), renderNormMatrix(), renderGenericTable(), renderRanking()
 *   - ICON_TABLE, ICON_CALC
 */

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
  document.getElementById('results-table-container').innerHTML = html;
}
