/**
 * Vercel Serverless Function: Detect Type
 * Auto-detect cost/benefit from criteria name using AI
 * Uses GLM API (fallback: keyword matching)
 */

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { name } = req.body;

    if (!name) {
      return res.status(400).json({ error: 'Criteria name is required' });
    }

    // First try fallback detection (fast, no API call)
    const fallbackResult = detectTypeFallback(name);
    
    // Then try AI detection for better accuracy
    const aiResult = await detectTypeWithAI(name);

    // Use AI result if available, otherwise fallback
    const finalType = aiResult || fallbackResult;

    return res.status(200).json({
      success: true,
      type: finalType,
      name: name,
      method: aiResult ? 'ai' : 'fallback'
    });

  } catch (error) {
    console.error('Detect type error:', error);
    
    // On error, return fallback result
    const fallbackResult = detectTypeFallback(req.body?.name || '');
    return res.status(200).json({
      success: true,
      type: fallbackResult,
      name: req.body?.name || '',
      method: 'fallback',
      error: error.message
    });
  }
}

/**
 * Fallback detection using keyword matching (no API needed)
 */
function detectTypeFallback(name) {
  const lower = name.toLowerCase();
  
  const costKeywords = [
    'harga', 'biaya', 'jarak', 'waktu', 'pengeluaran', 'ongkos', 'tarif',
    'kerusakan', 'rugi', 'kerugian', 'hutang', 'kredit', 'cacat', 'risiko',
    'resiko', 'susut', 'penyusutan', 'kriminalitas', 'macet', 'kemacetan',
    'bunga', 'pajak', 'denda', 'kekurangan', 'keluhan', 'komplain',
    'keterlambatan', 'lambat', 'cicilan', 'delay', 'latency', 'error',
    'failure', 'cost', 'price', 'expense', 'distance', 'time', 'risk',
    'loss', 'fee', 'charge', 'penalty', 'defect', 'damage'
  ];
  
  const benefitKeywords = [
    'kualitas', 'kapasitas', 'layanan', 'stok', 'nilai', 'skor', 'performa',
    'rating', 'kecepatan', 'kepuasan', 'laba', 'keuntungan', 'untung',
    'pendapatan', 'penghasilan', 'gaji', 'fasilitas', 'pengalaman', 'garansi',
    'prestasi', 'keamanan', 'kenyamanan', 'omset', 'omzet', 'keindahan',
    'estetika', 'ketahanan', 'awet', 'akreditasi', 'kesehatan', 'reputasi',
    'kepercayaan', 'bonus', 'diskon', 'potongan', 'quality', 'speed',
    'performance', 'benefit', 'profit', 'income', 'service', 'value',
    'score', 'rating', 'revenue', 'satisfaction', 'efficiency', 'success'
  ];
  
  if (costKeywords.some(k => lower.includes(k))) return 'cost';
  if (benefitKeywords.some(k => lower.includes(k))) return 'benefit';
  
  return 'benefit'; // Default to benefit
}

/**
 * AI detection using GLM (more accurate)
 */
async function detectTypeWithAI(name) {
  const apiKey = process.env.GLM_API_KEY;
  
  if (!apiKey) {
    console.warn('GLM_API_KEY not configured, using fallback');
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
        model: 'glm-4-flash', // Use fast model for quick detection
        messages: [
          { role: 'system', content: 'Jawab hanya dengan "cost" atau "benefit", tanpa penjelasan.' },
          { role: 'user', content: prompt }
        ],
        max_tokens: 10,
        temperature: 0.1
      })
    });

    if (!response.ok) {
      console.warn('GLM API error:', response.status);
      return null;
    }

    const data = await response.json();
    const resultText = data.choices?.[0]?.message?.content?.toLowerCase().trim() || '';
    
    if (resultText.includes('cost')) return 'cost';
    if (resultText.includes('benefit')) return 'benefit';
    
    return null;
    
  } catch (error) {
    console.warn('AI detection failed:', error.message);
    return null;
  }
}