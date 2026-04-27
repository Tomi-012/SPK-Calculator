/**
 * Vercel Serverless Function: Ask AI
 * Handles AI requests with automatic provider detection
 * 
 * Providers:
 * - GLM Global Coding Plan (glm-* models)
 * - Alibaba Qwen/DashScope (qwen-* models)
 */

export default async function handler(req, res) {
  // Only allow POST requests
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { question, image, model, method, methodInfo } = req.body;

    // Debug logging
    console.log('Request received:', { 
      model, 
      method, 
      hasQuestion: !!question, 
      hasImage: !!image 
    });

    if (!question && !image) {
      return res.status(400).json({ error: 'Question or image is required' });
    }

    if (!model) {
      return res.status(400).json({ error: 'Model is required' });
    }

    // Detect provider from model name
    const provider = detectProvider(model);
    console.log('Detected provider:', provider);
    
    if (!provider) {
      return res.status(400).json({ error: 'Unknown provider for model: ' + model });
    }
    
    // Build system prompt based on method
    const systemPrompt = buildMethodSystemPrompt(method, methodInfo);
    
    // Build messages
    const messages = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: buildUserContent(question, image) }
    ];

    // Call appropriate API
    let response;
    if (provider === 'glm') {
      response = await callGLMApi(model, messages);
    } else if (provider === 'qwen') {
      response = await callQwenApi(model, messages, image);
    }

    console.log('API response received successfully');

    return res.status(200).json({ 
      success: true, 
      answer: response,
      model: model,
      provider: provider
    });

  } catch (error) {
    console.error('Ask AI error:', error.message);
    console.error('Stack:', error.stack);
    
    return res.status(500).json({ 
      error: 'Internal server error', 
      message: error.message,
      details: error.stack
    });
  }
}

/**
 * Detect provider from model name
 */
function detectProvider(model) {
  const modelLower = model.toLowerCase();
  
  // GLM models
  if (modelLower.startsWith('glm-') || modelLower.includes('glm')) {
    return 'glm';
  }
  
  // Qwen models
  if (modelLower.startsWith('qwen') || modelLower.includes('qwen')) {
    return 'qwen';
  }
  
  return null;
}

/**
 * Build system prompt for specific SPK method
 */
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

/**
 * Build user content (text + image if provided)
 */
function buildUserContent(question, image) {
  if (image) {
    // Multimodal content with image
    return [
      { type: 'text', text: question || 'Jelaskan soal pada gambar ini dan berikan solusi langkah demi langkah.' },
      { type: 'image_url', image_url: { url: image } } // image should be base64 data URL
    ];
  }
  return question;
}

/**
 * Call GLM API (OpenAI-compatible)
 */
async function callGLMApi(model, messages) {
  const apiKey = process.env.GLM_API_KEY;
  
  console.log('GLM API Key present:', !!apiKey);
  
  if (!apiKey) {
    throw new Error('GLM_API_KEY not configured in Vercel environment. Go to Vercel Dashboard > Settings > Environment Variables to add it.');
  }

  console.log('Calling GLM API:', {
    endpoint: 'https://api.z.ai/api/coding/paas/v4/chat/completions',
    model: model
  });

  try {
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

    console.log('GLM API response status:', response.status);

    if (!response.ok) {
      const errorText = await response.text();
      console.error('GLM API error response:', errorText);
      
      let errorData;
      try {
        errorData = JSON.parse(errorText);
      } catch {
        errorData = { message: errorText };
      }
      
      throw new Error(`GLM API error (${response.status}): ${errorData.error?.message || errorData.message || 'Unknown error'}`);
    }

    const data = await response.json();
    console.log('GLM API response data keys:', Object.keys(data));
    
    if (!data.choices || !data.choices[0] || !data.choices[0].message) {
      console.error('Unexpected GLM response format:', JSON.stringify(data).substring(0, 500));
      throw new Error('Unexpected response format from GLM API');
    }
    
    return data.choices[0].message.content || 'No response from GLM';
  } catch (fetchError) {
    console.error('GLM API fetch error:', fetchError.message);
    throw fetchError;
  }
}

/**
 * Call Alibaba Qwen/DashScope API
 */
async function callQwenApi(model, messages, hasImage) {
  const apiKey = process.env.ALIBABA_API_KEY;
  
  console.log('Alibaba API Key present:', !!apiKey);
  
  if (!apiKey) {
    throw new Error('ALIBABA_API_KEY not configured in Vercel environment. Go to Vercel Dashboard > Settings > Environment Variables to add it.');
  }

  // Determine endpoint based on whether image is provided
  const baseUrl = 'https://dashscope-intl.aliyuncs.com/api/v1';
  const endpoint = hasImage 
    ? '/services/aigc/multimodal-generation/generation'
    : '/services/aigc/text-generation/generation';

  // Qwen API format differs slightly
  const requestBody = {
    model: model,
    input: {
      messages: messages
    },
    parameters: {
      max_tokens: 4000,
      temperature: 0.7,
      result_format: 'message'
    }
  };

  console.log('Calling Qwen API:', {
    endpoint: baseUrl + endpoint,
    model: model
  });

  try {
    const response = await fetch(baseUrl + endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify(requestBody)
    });

    console.log('Qwen API response status:', response.status);

    if (!response.ok) {
      const errorText = await response.text();
      console.error('Qwen API error response:', errorText);
      
      let errorData;
      try {
        errorData = JSON.parse(errorText);
      } catch {
        errorData = { message: errorText };
      }
      
      throw new Error(`Qwen API error (${response.status}): ${errorData.message || errorData.code || 'Unknown error'}`);
    }

    const data = await response.json();
    console.log('Qwen API response data keys:', Object.keys(data));
    
    // Handle different response formats
    const content = data.output?.choices?.[0]?.message?.content 
      || data.output?.text 
      || data.output?.results?.[0]?.output?.text;
    
    if (!content) {
      console.error('Unexpected Qwen response format:', JSON.stringify(data).substring(0, 500));
      throw new Error('Unexpected response format from Qwen API');
    }
    
    return content;
  } catch (fetchError) {
    console.error('Qwen API fetch error:', fetchError.message);
    throw fetchError;
  }
}