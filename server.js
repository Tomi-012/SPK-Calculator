/**
 * Local Development Server for SPK Calculator
 * 
 * This server allows you to run the app locally with the AI features working.
 * Run: npm install && npm run dev
 * Then open: http://localhost:3000
 */

const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// Enable CORS for all routes
app.use(cors());

// Parse JSON bodies
app.use(express.json({ limit: '10mb' }));

// Serve static files from root directory
app.use(express.static(path.join(__dirname)));

// ===== API HANDLERS =====

// Import environment variables from .env file for local development
// In Vercel, these are set in Vercel Dashboard
require('dotenv').config();

/**
 * Ask AI endpoint
 */
app.post('/api/ask-ai', async (req, res) => {
  try {
    const { question, image, model, method, methodInfo } = req.body;

    console.log('[ask-ai] Request:', { model, method, hasQuestion: !!question, hasImage: !!image });

    if (!question && !image) {
      return res.status(400).json({ error: 'Question or image is required' });
    }

    if (!model) {
      return res.status(400).json({ error: 'Model is required' });
    }

    const provider = detectProvider(model);
    
    if (!provider) {
      return res.status(400).json({ error: 'Unknown provider for model: ' + model });
    }

    const systemPrompt = buildMethodSystemPrompt(method, methodInfo);
    
    const messages = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: buildUserContent(question, image) }
    ];

    let response;
    if (provider === 'glm') {
      response = await callGLMApi(model, messages);
    } else if (provider === 'qwen') {
      response = await callQwenApi(model, messages, image);
    }

    console.log('[ask-ai] Success:', { provider, model });

    res.json({ 
      success: true, 
      answer: response,
      model: model,
      provider: provider
    });

  } catch (error) {
    console.error('[ask-ai] Error:', error.message);
    res.status(500).json({ 
      error: 'Internal server error', 
      message: error.message 
    });
  }
});

/**
 * Detect type endpoint
 */
app.post('/api/detect-type', async (req, res) => {
  try {
    const { name } = req.body;

    if (!name) {
      return res.status(400).json({ error: 'Criteria name is required' });
    }

    const fallbackResult = detectTypeFallback(name);
    const aiResult = await detectTypeWithAI(name);
    const finalType = aiResult || fallbackResult;

    res.json({
      success: true,
      type: finalType,
      name: name,
      method: aiResult ? 'ai' : 'fallback'
    });

  } catch (error) {
    console.error('[detect-type] Error:', error.message);
    const fallbackResult = detectTypeFallback(req.body?.name || '');
    res.json({
      success: true,
      type: fallbackResult,
      name: req.body?.name || '',
      method: 'fallback',
      error: error.message
    });
  }
});

// ===== HELPER FUNCTIONS =====

function detectProvider(model) {
  const modelLower = model.toLowerCase();
  if (modelLower.startsWith('glm-') || modelLower.includes('glm')) return 'glm';
  if (modelLower.startsWith('qwen') || modelLower.includes('qwen')) return 'qwen';
  return null;
}

function buildMethodSystemPrompt(method, methodInfo) {
  const methodPrompts = {
    saw: `Kamu adalah ahli Sistem Pendukung Keputusan (SPK) metode SAW (Simple Additive Weighting).
    
Langkah penyelesaian SAW:
1. Buat matriks keputusan X dengan alternatif (baris) dan kriteria (kolom)
2. Normalisasi matriks:
   - Benefit: Rij = Xij / Max(Xj)
   - Cost: Rij = Min(Xj) / Xij
3. Hitung nilai preferensi: Vi = Σ(Wj × Rij) untuk setiap alternatif
4. Ranking: alternatif dengan Vi tertinggi adalah terbaik

Jelaskan langkah demi langkah dengan angka konkret.`,

    wp: `Kamu adalah ahli Sistem Pendukung Keputusan (SPK) metode WP (Weighted Product).

Langkah penyelesaian WP:
1. Buat matriks keputusan X
2. Normalisasi bobot: Wj' = Wj / Σ(Wj)
3. Hitung nilai preferensi: Si = Σ(Xij^Wj') dengan pangkat:
   - Benefit: pangkat positif (+Wj')
   - Cost: pangkat negatif (-Wj')
4. Normalisasi Si: Vi = Si / Σ(Si)
5. Ranking: Vi tertinggi adalah terbaik

Jelaskan langkah demi langkah dengan angka konkret.`,

    ahp: `Kamu adalah ahli Sistem Pendukung Keputusan (SPK) metode AHP (Analytical Hierarchy Process).

Langkah penyelesaian AHP:
1. Buat matriks perbandingan berpasangan kriteria (skala Saaty 1-9)
2. Hitung eigen vector/prioritas kriteria
3. Hitung Consistency Ratio (CR): CR = CI/RI, CI = (λmax - n)/(n-1)
   - Jika CR < 0.1 → konsisten, lanjut
   - Jika CR > 0.1 → tidak konsisten, perbaiki matriks
4. Untuk subkriteria: tentukan range nilai dan prioritas
5. Hitung nilai alternatif dengan bobot AHP
6. Ranking alternatif

Jelaskan langkah demi langkah dengan CR calculation.`,

    topsis: `Kamu adalah ahli Sistem Pendukung Keputusan (SPK) metode TOPSIS.

Langkah penyelesaian TOPSIS:
1. Buat matriks keputusan X
2. Normalisasi matriks: rij = xij / √Σ(xi²j)
3. Matriks ternormalisasi terbobot: yij = rij × wj
4. Tentukan solusi ideal positif (A+) dan negatif (A-):
   - Benefit: A+ = max, A- = min
   - Cost: A+ = min, A- = max
5. Hitung jarak: Di+ = √Σ(yij - yi+)², Di- = √Σ(yij - yi-)²
6. Hitung kedekatan relatif: Ci = Di- / (Di+ + Di-)
7. Ranking: Ci tertinggi adalah terbaik

Jelaskan dengan angka konkret.`,

    moora: `Kamu adalah ahli Sistem Pendukung Keputusan (SPK) metode MOORA.

Langkah penyelesaian MOORA:
1. Buat matriks keputusan X
2. Normalisasi: rij = xij / √Σ(xi²j)
3. Matriks ternormalisasi terbobot: yij = rij × wj
4. Hitung Yi = Σ(yij benefit) - Σ(yij cost)
5. Ranking: Yi tertinggi adalah terbaik

Jelaskan langkah demi langkah.`,

    vikor: `Kamu adalah ahli Sistem Pendukung Keputusan (SPK) metode VIKOR.

Langkah penyelesaian VIKOR:
1. Normalisasi matriks seperti TOPSIS
2. Tentukan f* (best) dan f- (worst) untuk setiap kriteria
3. Hitung S (group utility): Si = Σwj × (f* - fi)/(f* - f-)
4. Hitung R (individual regret): Ri = max[wj × (f* - fi)/(f* - f-)]
5. Hitung Q: Qi = v×(Si - S*)/(S- - S*) + (1-v)×(Ri - R*)/(R- - R*)
   - v = bobot strategi mayoritas (default 0.5)
6. Ranking: Q terendah adalah terbaik (compromise solution)

Jelaskan dengan parameter v.`,

    promethee: `Kamu adalah ahli Sistem Pendukung Keputusan (SPK) metode PROMETHEE.

Langkah penyelesaian PROMETHEE:
1. Hitung difference: d(a,b) = f(a) - f(b) untuk setiap kriteria
2. Hitung preference function P(a,b) berdasarkan jenis:
   - Usual: P = 0 jika d≤0, P = 1 jika d>0
   - V-Shape: P = d/p (linear)
3. Hitung weighted preference: π(a,b) = Σwj × Pj(a,b)
4. Hitung leaving flow: φ+(a) = Σπ(a,x) / (n-1)
5. Hitung entering flow: φ-(a) = Σπ(x,a) / (n-1)
6. Net flow: φ(a) = φ+(a) - φ-(a)
7. Ranking: φ tertinggi adalah terbaik

Jelaskan dengan preference function.`,

    electre: `Kamu adalah ahli Sistem Pendukung Keputusan (SPK) metode ELECTRE.

Langkah penyelesaian ELECTRE:
1. Normalisasi matriks dan bobot
2. Hitung weighted normalized matrix: vij = rij × wj
3. Concordance matrix: C(a,b) = Σwj untuk kriteria dimana a ≥ b
4. Discordance matrix: D(a,b) = max(vij(b) - vij(a)) / max(vij(b) - vij(a))
5. Threshold: c̄ = ΣC / n(n-1), d̄ = ΣD / n(n-1)
6. Dominance matrix: F(a,b) = 1 jika C ≥ c̄ dan D ≤ d̄
7. Ranking berdasarkan dominasi

Jelaskan concordance/discordance.`,

    waspas: `Kamu adalah ahli Sistem Pendukung Keputusan (SPK) metode WASPAS.

Langkah penyelesaian WASPAS (gabungan WSM + WPM):
1. WSM (Weighted Sum Model): Qi(WSM) = Σwj × xij (ternormalisasi)
2. WPM (Weighted Product Model): Qi(WPM) = Π(xij^wj)
3. WASPAS: Qi = λ × Qi(WSM) + (1-λ) × Qi(WPM)
   - λ = parameter (0-1), default 0.5
4. Ranking: Qi tertinggi adalah terbaik

Jelaskan dengan parameter λ.`,

    smart: `Kamu adalah ahli Sistem Pendukung Keputusan (SPK) metode SMART.

Langkah penyelesaian SMART:
1. Tentukan bobot kriteria (normalisasi Σw = 1)
2. Konversi nilai ke skala utilitas (0-1):
   - Benefit: ui = (x - min) / (max - min)
   - Cost: ui = (max - x) / (max - min)
3. Hitung total utility: Ui = Σwj × uij
4. Ranking: Ui tertinggi adalah terbaik

Jelaskan konversi utilitas.`
  };

  return methodPrompts[method] || `Kamu adalah ahli Sistem Pendukung Keputusan (SPK). Jelaskan langkah penyelesaian dengan angka konkret.`;
}

function buildUserContent(question, image) {
  if (image) {
    return [
      { type: 'text', text: question || 'Jelaskan soal pada gambar ini dan berikan solusi langkah demi langkah.' },
      { type: 'image_url', image_url: { url: image } }
    ];
  }
  return question;
}

async function callGLMApi(model, messages) {
  const apiKey = process.env.GLM_API_KEY;
  
  if (!apiKey) {
    throw new Error('GLM_API_KEY not found. Set it in .env file or Vercel Dashboard.');
  }

  const response = await fetch('https://api.z.ai/api/coding/paas/v4/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model: model,
      messages: messages,
      max_tokens: 4000,
      temperature: 0.7
    })
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({ message: response.statusText }));
    throw new Error(`GLM API error: ${errorData.error?.message || errorData.message || response.status}`);
  }

  const data = await response.json();
  return data.choices?.[0]?.message?.content || 'No response from GLM';
}

async function callQwenApi(model, messages, hasImage) {
  const apiKey = process.env.ALIBABA_API_KEY;
  
  if (!apiKey) {
    throw new Error('ALIBABA_API_KEY not found. Set it in .env file or Vercel Dashboard.');
  }

  const baseUrl = 'https://dashscope-intl.aliyuncs.com/api/v1';
  const endpoint = hasImage 
    ? '/services/aigc/multimodal-generation/generation'
    : '/services/aigc/text-generation/generation';

  const requestBody = {
    model: model,
    input: { messages: messages },
    parameters: { max_tokens: 4000, temperature: 0.7, result_format: 'message' }
  };

  const response = await fetch(baseUrl + endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`
    },
    body: JSON.stringify(requestBody)
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({ message: response.statusText }));
    throw new Error(`Qwen API error: ${errorData.message || errorData.code || response.status}`);
  }

  const data = await response.json();
  return data.output?.choices?.[0]?.message?.content || data.output?.text || 'No response from Qwen';
}

function detectTypeFallback(name) {
  const lower = name.toLowerCase();
  
  const costKeywords = ['harga', 'biaya', 'jarak', 'waktu', 'pengeluaran', 'ongkos', 'tarif', 'kerusakan', 'rugi', 'kerugian', 'hutang', 'kredit', 'cacat', 'risiko', 'resiko', 'susut', 'penyusutan', 'kriminalitas', 'macet', 'kemacetan', 'bunga', 'pajak', 'denda', 'kekurangan', 'keluhan', 'komplain', 'keterlambatan', 'lambat', 'cicilan', 'delay', 'latency', 'error', 'failure', 'cost', 'price', 'expense', 'distance', 'time', 'risk', 'loss', 'fee', 'charge', 'penalty', 'defect', 'damage'];
  
  const benefitKeywords = ['kualitas', 'kapasitas', 'layanan', 'stok', 'nilai', 'skor', 'performa', 'rating', 'kecepatan', 'kepuasan', 'laba', 'keuntungan', 'untung', 'pendapatan', 'penghasilan', 'gaji', 'fasilitas', 'pengalaman', 'garansi', 'prestasi', 'keamanan', 'kenyamanan', 'omset', 'omzet', 'keindahan', 'estetika', 'ketahanan', 'awet', 'akreditasi', 'kesehatan', 'reputasi', 'kepercayaan', 'bonus', 'diskon', 'potongan', 'quality', 'speed', 'performance', 'benefit', 'profit', 'income', 'service', 'value', 'score', 'rating', 'revenue', 'satisfaction', 'efficiency', 'success'];
  
  if (costKeywords.some(k => lower.includes(k))) return 'cost';
  if (benefitKeywords.some(k => lower.includes(k))) return 'benefit';
  
  return 'benefit';
}

async function detectTypeWithAI(name) {
  const apiKey = process.env.GLM_API_KEY;
  
  if (!apiKey) {
    console.warn('[detect-type] GLM_API_KEY not configured, using fallback');
    return null;
  }

  const prompt = `Kamu adalah ahli dalam Sistem Pendukung Keputusan.
Tugas: Tentukan apakah kriteria berikut adalah "cost" atau "benefit".
Definisi:
- COST: Kriteria yang nilainya lebih kecil lebih baik (misal: harga, biaya, jarak, waktu, risiko)
- BENEFIT: Kriteria yang nilainya lebih besar lebih baik (misal: kualitas, kecepatan, kepuasan, keamanan)
Nama kriteria: "${name}"
Jawab HANYA dengan satu kata: "cost" atau "benefit". Jangan ada penjelasan lain.`;

  try {
    const response = await fetch('https://api.z.ai/api/coding/paas/v4/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: 'glm-4-flash',
        messages: [
          { role: 'system', content: 'Jawab hanya dengan "cost" atau "benefit", tanka penjelasan.' },
          { role: 'user', content: prompt }
        ],
        max_tokens: 10,
        temperature: 0.1
      })
    });

    if (!response.ok) return null;

    const data = await response.json();
    const resultText = data.choices?.[0]?.message?.content?.toLowerCase().trim() || '';
    
    if (resultText.includes('cost')) return 'cost';
    if (resultText.includes('benefit')) return 'benefit';
    
    return null;
    
  } catch (error) {
    console.warn('[detect-type] AI detection failed:', error.message);
    return null;
  }
}

// ===== START SERVER =====

app.listen(PORT, () => {
  console.log('');
  console.log('========================================');
  console.log('  SPK Calculator - Local Development Server');
  console.log('========================================');
  console.log('');
  console.log(`  Server running at: http://localhost:${PORT}`);
  console.log('');
  console.log('  Available methods:');
  console.log('    - http://localhost:' + PORT + '/methods/saw.html');
  console.log('    - http://localhost:' + PORT + '/methods/wp.html');
  console.log('    - http://localhost:' + PORT + '/methods/ahp.html');
  console.log('    - http://localhost:' + PORT + '/methods/topsis.html');
  console.log('    - etc.');
  console.log('');
  console.log('  AI Chat:');
  console.log('    - http://localhost:' + PORT + '/methods/saw-ai.html');
  console.log('    - http://localhost:' + PORT + '/methods/wp-ai.html');
  console.log('    - etc.');
  console.log('');
  console.log('  API Endpoints:');
  console.log('    - POST http://localhost:' + PORT + '/api/ask-ai');
  console.log('    - POST http://localhost:' + PORT + '/api/detect-type');
  console.log('');
  console.log('  Press Ctrl+C to stop');
  console.log('========================================');
  console.log('');
});