# 📊 SPK Calculator — Sistem Pendukung Keputusan Multi-Metode

Aplikasi web **Kalkulator Sistem Pendukung Keputusan (SPK)** dengan **10 metode perhitungan**. Dirancang untuk memberikan transparansi perhitungan langkah demi langkah — sangat cocok untuk verifikasi tugas kuliah maupun presentasi akademik.

## 🧮 Metode yang Didukung

| Metode | Nama Lengkap |
|--------|--------------|
| SAW | Simple Additive Weighting |
| WP | Weighted Product |
| AHP | Analytical Hierarchy Process (dengan uji konsistensi CR) |
| TOPSIS | Technique for Order of Preference by Similarity to Ideal Solution |
| MOORA | Multi-Objective Optimization on the Basis of Ratio Analysis |
| VIKOR | VIsekriterijumsko KOmpromisno Rangiranje |
| PROMETHEE | Preference Ranking Organization Method for Enrichment Evaluation |
| ELECTRE | Elimination Et Choix Traduisant la Realité |
| WASPAS | Weighted Aggregated Sum Product Assessment |
| SMART | Simple Multi-Attribute Rating Technique |

Setiap metode tersedia dalam dua varian: kalkulator biasa (`methods/<metode>.html`) dan versi dengan **AI Chat** (`methods/<metode>-ai.html`) untuk penjelasan interaktif.

## ✨ Fitur Utama

- **UI Wizard Multi-Langkah**: Konfigurasi → Bobot Kriteria → Matriks Penilaian → Hasil.
- **Auto-Detect Cost/Benefit**: Sifat kriteria terdeteksi otomatis dari namanya (misal: "Harga" → *Cost*, "Kualitas" → *Benefit*).
- **Distribusi Bobot Rata (Smart Autofill)**: Bobot dibagikan dalam pecahan cantik sehingga **total selalu genap 1.0**.
- **Mode Dual-Presisi ⚙️**:
  - **Langkah Manual (Pemotongan 4 Desimal)**: mencocokkan perhitungan tulisan tangan — `0.333333` dipotong (*truncate*) menjadi persis `0.3333`.
  - **Float Sistem Komputer**: akurasi penuh IEEE 754 double precision 64-bit.
- **Log Perhitungan Transparan**: setiap pembagian (normalisasi R) dan perkalian bobot (V) ditampilkan detail.
- **PWA**: dapat di-install ke perangkat dan berfungsi offline (kecuali fitur AI Chat).
- **AI Chat**: penjelasan interaktif per metode via GLM (Z.ai) atau Qwen (Alibaba DashScope), diproxy melalui backend agar API key tetap aman.

## 🛠️ Stack Teknologi

- **Frontend**: HTML5, Vanilla JavaScript, CSS3 (Glassmorphism, Dark Mode) — tanpa framework.
- **Backend (opsional, untuk AI Chat)**: Node.js + Express (`server.js`) untuk development lokal; Vercel Serverless Function (`api/chat.js`) untuk production.

## 🚀 Cara Menjalankan

### Kalkulator saja (tanpa AI Chat)
Buka `index.html` langsung di browser, atau melalui Live Server / Laragon / XAMPP. Tidak butuh `npm install`.

### Dengan AI Chat (development lokal)
1. Install dependencies:
   ```bash
   npm install
   ```
2. Buat file `.env` di root project:
   ```env
   GLM_API_KEY=your_glm_api_key
   ALIBABA_API_KEY=your_alibaba_api_key
   ```
3. Jalankan server:
   ```bash
   npm run dev
   ```
4. Buka `http://localhost:3000`.

### Deploy ke Vercel
1. Import repository ke Vercel.
2. Set Environment Variables di **Dashboard → Settings → Environment Variables**:
   - `GLM_API_KEY` dan/atau `ALIBABA_API_KEY`
   - `ALLOWED_ORIGINS` (opsional) — daftar origin tambahan yang boleh mengakses `/api/chat`, dipisah koma (misal custom domain). Same-origin dan localhost sudah diizinkan otomatis.
3. Deploy. File development (folder `scripts/`, `docs/`, dll.) otomatis dikecualikan via `.vercelignore`.

## 📝 Konfigurasi Presisi

Secara bawaan kalkulator menyala dalam mode **Presisi Langkah Manual** (truncate 4 desimal, bukan pembulatan). Untuk presisi float penuh: pada Langkah 1 (Konfigurasi Awal) → pilih mode **"Float Sistem (Akurasi Tinggi Komputer)"**.

## 📄 Lisensi

[MIT License](LICENSE)
