/**
 * SPK Calculator — methods/wp.js
 * Metode: WP (Weighted Product)
 * -------------------------------------------
 * Bergantung pada (dari app.js):
 *   - state, getCommonData(), getColMaxMin()
 *   - R4(), R3(), fmt(), fmt3(), escapeHtml()
 *   - renderBanner(), renderOriginalMatrix(), renderRanking()
 *   - ICON_TABLE, ICON_CALC
 */

function calculateWP() {
  var d = getCommonData(),
    na = d.na,
    nc = d.nc,
    crit = d.crit,
    mat = d.mat;
  var mm = getColMaxMin(mat, nc),
    colMax = mm.colMax,
    colMin = mm.colMin;

  // Step 1 — Matriks Keputusan (nilai awal sudah ditampilkan di renderOriginalMatrix)

  // Step 2 — Vektor S: S_i = Π (x_ij ^ w_j) untuk benefit, Π ((1/x_ij) ^ w_j) untuk cost
  var S = [];
  for (var i = 0; i < na; i++) {
    var product = 1;
    for (var j = 0; j < nc; j++) {
      var val = mat[i][j];
      // Untuk cost, balik nilai: 1/x
      if (crit[j].type === 'cost') {
        val = 1 / val;
      }
      // Pangkat dengan bobot asli (tidak dinormalisasi)
      product *= Math.pow(val, crit[j].weight);
    }
    S[i] = R4(product);
  }

  // Step 3 — Normalisasi V: V_i = S_i / ΣS
  var sumS = S.reduce(function (a, b) {
    return a + b;
  }, 0);
  var V = S.map(function (s) {
    return R4(s / sumS);
  });
  var ranked = V.map(function (v, i) {
    return { alt: 'A' + (i + 1), score: v };
  }).sort(function (a, b) {
    return b.score - a.score;
  });

  var html = renderBanner(ranked[0], 'WP', 'Skor WP tertinggi');
  html += renderOriginalMatrix(mat, crit, colMax, colMin);

  // Step 2 — Matriks dengan nilai cost yang sudah dibalik (1/x)
  var flippedMat = [];
  for (var i = 0; i < na; i++) {
    flippedMat[i] = [];
    for (var j = 0; j < nc; j++) {
      if (crit[j].type === 'cost') {
        flippedMat[i][j] = R4(1 / mat[i][j]);
      } else {
        flippedMat[i][j] = mat[i][j];
      }
    }
  }

  // Header tabel: Kriteria + bobot
  var headerRow = '<tr><th>Alternatif</th>';
  for (var j = 0; j < nc; j++) {
    headerRow +=
      '<th>' +
      crit[j].name +
      '<br><small>' +
      crit[j].type +
      '</small><br><small>w=' +
      fmt(crit[j].weight) +
      '</small></th>';
  }
  headerRow += '</tr>';

  // Baris matriks flipped
  var matRows = '';
  for (var i = 0; i < na; i++) {
    matRows += '<tr><td><span class="label-alt">A' + (i + 1) + '</span></td>';
    for (var j = 0; j < nc; j++) {
      var cellVal = flippedMat[i][j];
      var originalVal = mat[i][j];
      var displayVal =
        crit[j].type === 'cost'
          ? '<span style="color:var(--accent)">1/' +
            originalVal +
            '</span><br>' +
            fmt(cellVal)
          : fmt(cellVal);
      matRows += '<td class="norm-value">' + displayVal + '</td>';
    }
    matRows += '</tr>';
  }

  html +=
    '<div class="result-section"><div class="result-card">' +
    '<div class="result-title">' +
    ICON_TABLE +
    ' Langkah 2a \u2014 Matriks dengan Nilai Cost Dibalik</div>' +
    '<p style="font-size:0.8rem;color:var(--text-secondary);margin-bottom:1rem;">Untuk kriteria cost, nilai dibalik: <code style="background:rgba(255,255,255,0.06);padding:0.2rem 0.5rem;border-radius:4px;font-family:var(--font-mono)">x\' = 1/x</code></p>' +
    '<div class="table-scroll-wrapper"><table class="norm-table"><thead>' +
    headerRow +
    '</thead><tbody>' +
    matRows +
    '</tbody></table></div></div></div>';

  // Step 2b — Detail perhitungan S untuk setiap alternatif
  var calcRows = '';
  for (var i = 0; i < na; i++) {
    var parts = '';
    var intermediateSteps = '';
    var finalProduct = 1;

    for (var j = 0; j < nc; j++) {
      if (j > 0) parts += ' \u00D7 ';
      var val = flippedMat[i][j];
      var weight = crit[j].weight;
      var powered = Math.pow(val, weight);
      finalProduct *= powered;

      // Tampilkan (1/x)^w untuk cost, x^w untuk benefit
      if (crit[j].type === 'cost') {
        parts += '(1/' + mat[i][j] + ')<sup>' + fmt(weight) + '</sup>';
      } else {
        parts += mat[i][j] + '<sup>' + fmt(weight) + '</sup>';
      }

      // Intermediate step
      intermediateSteps +=
        '<span style="margin-right:0.5rem">' + fmt(powered) + '</span>';
    }

    calcRows +=
      '<div class="log-entry"><div class="log-alt">Alternatif A' +
      (i + 1) +
      '</div>' +
      '<div class="log-formula" style="font-size:0.85rem">' +
      parts +
      '</div>' +
      '<div class="log-formula" style="font-size:0.8rem;color:var(--text-secondary);margin:0.3rem 0">' +
      intermediateSteps +
      '</div>' +
      '<div class="log-formula">S<sub>A' +
      (i + 1) +
      '</sub> = <span class="op-eq">' +
      fmt(S[i]) +
      '</span></div></div>';
  }

  html +=
    '<div class="result-section"><div class="result-card">' +
    '<div class="result-title">' +
    ICON_CALC +
    ' Langkah 2b \u2014 Perhitungan Vektor S</div>' +
    '<p style="font-size:0.8rem;color:var(--text-secondary);margin-bottom:1rem;">Rumus: <code style="background:rgba(255,255,255,0.06);padding:0.2rem 0.5rem;border-radius:4px;font-family:var(--font-mono)">S<sub>i</sub> = \u03A0 (x<sub>ij</sub><sup>w<sub>j</sub></sup>) benefit | S<sub>i</sub> = \u03A0 ((1/x<sub>ij</sub>)<sup>w<sub>j</sub></sup>) cost</code></p>' +
    '<div class="calc-log">' +
    calcRows +
    '</div></div></div>';

  // Step 3 — Normalisasi V
  var normRows = '';
  for (var i = 0; i < na; i++) {
    normRows +=
      '<div class="log-entry"><div class="log-alt">Alternatif A' +
      (i + 1) +
      '</div>' +
      '<div class="log-formula">V<sub>A' +
      (i + 1) +
      '</sub> = ' +
      fmt(S[i]) +
      ' / ' +
      fmt(sumS) +
      ' = <span class="op-eq">' +
      fmt(V[i]) +
      '</span></div></div>';
  }

  html +=
    '<div class="result-section"><div class="result-card">' +
    '<div class="result-title">' +
    ICON_CALC +
    ' Langkah 3 \u2014 Normalisasi Vektor V</div>' +
    '<p style="font-size:0.8rem;color:var(--text-secondary);margin-bottom:1rem;">Rumus: <code style="background:rgba(255,255,255,0.06);padding:0.2rem 0.5rem;border-radius:4px;font-family:var(--font-mono)">V<sub>i</sub> = S<sub>i</sub> / \u03A3 S<sub>k</sub></code></p>' +
    '<p style="font-size:0.8rem;color:var(--text-secondary);margin-bottom:1rem;">Total \u03A3S = <strong>' +
    fmt(sumS) +
    '</strong></p>' +
    '<div class="calc-log">' +
    normRows +
    '</div></div></div>';

  html += renderRanking(ranked, 'WP');
  document.getElementById('results-table-container').innerHTML = html;
}
