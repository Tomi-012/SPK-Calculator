<div align="center">

<img src="img/icon-spk.PNG" alt="SPK Calculator Logo" width="88" height="88" />

# SPK Calculator

**Kalkulator Sistem Pendukung Keputusan Multi-Metode + Asisten AI Dinamis & Aman**

*Transparansi perhitungan langkah demi langkah untuk 10 metode SPK populer — lengkap dengan AI Chat multimodal tanpa hardcode model dan pertahanan keamanan AI berlapis.*

<p>
  <img src="https://img.shields.io/badge/Metode_SPK-10_Metode-f59e0b?style=flat-square" alt="10 Metode SPK" />
  <img src="https://img.shields.io/badge/Frontend-Vanilla_JS_%2B_CSS3-141820?style=flat-square&logo=javascript&logoColor=f59e0b" alt="Vanilla JS" />
  <img src="https://img.shields.io/badge/Backend-Node.js_%2B_Vercel-141820?style=flat-square&logo=vercel&logoColor=ffffff" alt="Node.js & Vercel" />
  <img src="https://img.shields.io/badge/AI_Models-Zero_Hardcode_Discovery-10b981?style=flat-square" alt="Dynamic AI Models" />
  <img src="https://img.shields.io/badge/AI_Security-Prompt_Injection_Shield-ef4444?style=flat-square" alt="AI Security" />
  <img src="https://img.shields.io/badge/PWA-Installable-f59e0b?style=flat-square" alt="PWA" />
  <img src="https://img.shields.io/badge/License-MIT-3b82f6?style=flat-square" alt="MIT License" />
</p>

<p>
  <a href="#-metode-yang-didukung">10 Metode SPK</a> •
  <a href="#-fitur-utama">Fitur Utama</a> •
  <a href="#-arsitektur-ai-dinamis-zero-hardcode">AI Dinamis</a> •
  <a href="#%EF%B8%8F-keamanan-ai--aplikasi">Keamanan AI</a> •
  <a href="#-cara-menjalankan">Cara Menjalankan</a> •
  <a href="#-deploy-ke-vercel">Deploy Vercel</a> •
  <a href="#-struktur-proyek">Struktur Proyek</a>
</p>

</div>

---

## 🎯 Tentang Proyek

**SPK Calculator** adalah aplikasi web berbahasa Indonesia untuk membantu mahasiswa, dosen, dan praktisi mengerjakan maupun memverifikasi perhitungan **Sistem Pendukung Keputusan (SPK)** secara transparan.

Mengusung identitas visual **"Kalkulator Mekanik + Struk"** (bodi graphite gelap, aksen instrumen amber, serta panel log perhitungan bergaya kertas struk), setiap metode menampilkan rincian rumus, normalisasi, pembobotan, hingga perangkingan akhir—dan kini dilengkapi **AI Chat khusus SPK** yang mampu membaca teks maupun foto soal secara interaktif.

---

## 🧮 Metode yang Didukung

Setiap metode tersedia dalam dua mode: **Kalkulator Interaktif** dan **Tanya AI** khusus metode tersebut.

| No | Metode | Nama Lengkap | Fokus Perhitungan | Halaman |
| :-: | :--- | :--- | :--- | :--- |
| 1 | **SAW** | Simple Additive Weighting | Normalisasi benefit/cost + penjumlahan terbobot ($V_i$) | [Kalkulator](methods/saw.html) · [AI Chat](methods/saw-ai.html) |
| 2 | **WP** | Weighted Product | Perpangkatan bobot (vektor $S$) & preferensi relatif (vektor $V$) | [Kalkulator](methods/wp.html) · [AI Chat](methods/wp-ai.html) |
| 3 | **AHP** | Analytical Hierarchy Process | Matriks perbandingan berpasangan, eigen vector, & uji konsistensi ($CR$) | [Kalkulator](methods/ahp.html) · [AI Chat](methods/ahp-ai.html) |
| 4 | **TOPSIS** | Technique for Order of Preference by Similarity to Ideal Solution | Solusi ideal positif ($A^+$) & negatif ($A^-$), jarak Euclidean, & kedekatan relatif | [Kalkulator](methods/topsis.html) · [AI Chat](methods/topsis-ai.html) |
| 5 | **MOORA** | Multi-Objective Optimization on the Basis of Ratio Analysis | Normalisasi rasio & optimasi nilai $Y_i = \text{Max} - \text{Min}$ | [Kalkulator](methods/moora.html) · [AI Chat](methods/moora-ai.html) |
| 6 | **VIKOR** | VIsekriterijumsko KOmpromisno Rangiranje | Nilai utilitas ($S_i$), penyesalan ($R_i$), & indeks kompromi ($Q_i$) | [Kalkulator](methods/vikor.html) · [AI Chat](methods/vikor-ai.html) |
| 7 | **PROMETHEE** | Preference Ranking Organization Method for Enrichment Evaluation | Leaving flow ($\Phi^+$), entering flow ($\Phi^-$), & net flow ($\Phi$) | [Kalkulator](methods/promethee.html) · [AI Chat](methods/promethee-ai.html) |
| 8 | **ELECTRE** | Elimination Et Choix Traduisant la Realité | Matriks concordance, discordance, threshold, & dominansi agregat | [Kalkulator](methods/electre.html) · [AI Chat](methods/electre-ai.html) |
| 9 | **WASPAS** | Weighted Aggregated Sum Product Assessment | Kombinasi WSM ($Q_1$) & WPM ($Q_2$) dengan koefisien $\lambda$ | [Kalkulator](methods/waspas.html) · [AI Chat](methods/waspas-ai.html) |
| 10 | **SMART** | Simple Multi-Attribute Rating Technique | Normalisasi bobot kriteria & nilai utilitas alternatif | [Kalkulator](methods/smart.html) · [AI Chat](methods/smart-ai.html) |

---

## ✨ Fitur Utama

### 🔢 Kalkulator SPK
- **Alur Wizard 3 Langkah Konsisten**: *Konfigurasi Awal → Input Data & Matriks → Hasil & Log Detail*.
- **Auto-Detect Cost / Benefit**: Sifat kriteria dikenali otomatis dari nama kriteria (mis. *Harga / Biaya* → `Cost`, *Kualitas / Pengalaman* → `Benefit`).
- **Smart Autofill Bobot**: Distribusi bobot otomatis dalam pecahan rapi sehingga **total selalu pas 1.0**.
- **Mode Dual-Presisi**:
  - **Langkah Manual (Truncate 4 Desimal)** — mencocokkan hitungan tulisan tangan (`0.333333` dipotong persis menjadi `0.3333`, bukan dibulatkan).
  - **Float Sistem Komputer** — presisi penuh IEEE 754 64-bit.
- **Log Perhitungan Transparan**: Setiap operasi pembagian, perpangkatan, normalisasi, dan perkalian bobot ditampilkan langkah demi langkah.
- **PWA Installable & Mobile-First**: Dapat dipasang ke HP/desktop dan seluruh kalkulator dapat berjalan **offline**.

### 🤖 AI Chat SPK (Multimodal & Smart Auto)
- **Zero-Hardcode Dynamic Models**: Website otomatis menarik model dari setiap provider AI yang aktif di `.env`, memverifikasi kesiapannya, lalu menyimpannya di cache—tidak perlu lagi maintenance daftar model secara manual.
- **Dukungan Gambar Soal (Vision)**: Kirim foto/screenshot soal lewat **Upload**, **Paste (`Ctrl+V`)**, atau **Drag & Drop**.
- **Smart Auto Mode**:
  - Untuk pertanyaan teks: otomatis memilih model **tercepat & terverifikasi** lintas provider dengan failover & cooldown otomatis.
  - Untuk pertanyaan bergambar: otomatis berpindah ke **model Vision terverifikasi**.
- **Dropdown Model Informatif**: Panel lebar tanpa teks terpotong, dilengkapi **kotak pencarian cepat** (ketik nama model, provider, atau `"vision"`), badge `Vision`, latency (`ms`), serta tombol **Refresh Model**.
- **Rendering Akademik**: Jawaban dirender dengan tabel Markdown rapi dan rumus matematika **LaTeX / KaTeX**, serta riwayat chat tersimpan otomatis per metode di `localStorage`.

---

## ⚙️ Arsitektur AI Dinamis (Zero-Hardcode)

Tidak ada lagi daftar model atau provider yang di-hardcode di HTML maupun JavaScript. Semua provider dibaca dari environment variables dan diverifikasi secara otomatis:

```mermaid
flowchart LR
    ENV[".env / Vercel Env Vars"] --> REG["api/_providers.js\nDeteksi Provider Aktif"]
    REG --> FETCH["GET /models\n(Paralel Semua Provider)"]
    FETCH --> FILTER["Filter Model Non-Chat\n(Exclude Embed/TTS/ASR/Image-Gen/Guard)"]
    FILTER --> PROBE["Live Readiness Probe\n(Verifikasi API Key + Ukur Latency ms)"]
    PROBE --> CACHE["Multi-Layer Cache\nMemory + Disk/.tmp + CDN + localStorage"]
    CACHE --> UI["Dropdown Model + Smart Auto\n(Teks & Vision Failover)"]
```

### Keunggulan Sistem Discovery Ini
1. **Benar-Benar Siap Pakai**: Model yang gagal autentikasi, tidak masuk paket API key (`400`/`401`/`403`/`404`/`429`), atau timeout langsung disaring saat probe. Hanya model yang terbukti berhasil merespons yang tampil.
2. **Instan Setelah Disimpan**: Hasil discovery disimpan di **memory cache**, **disk cache** (`.cache/models-cache.json` di lokal, `/tmp/spk-models-cache.json` + edge cache di Vercel), serta **`localStorage`** browser.
3. **Tambah Provider Tanpa Ubah Kode**: Cukup tambahkan variabel `AI_PROVIDER_<NAMA>_BASE_URL` dan `AI_PROVIDER_<NAMA>_API_KEY` untuk provider OpenAI-compatible apa pun (Groq, OpenRouter, OpenAI, Together, DeepSeek, dll.).

---

## 🛡️ Keamanan AI & Aplikasi

Karena fitur AI terhubung ke API key server dan menerima input teks/gambar dari pengguna publik, seluruh alur AI dilindungi dengan pendekatan **Defense-in-Depth** di [`api/_prompts.js`](api/_prompts.js), [`api/_security.js`](api/_security.js), [`api/chat.js`](api/chat.js), [`server.js`](server.js), dan [`chat-ai.js`](chat-ai.js):

| Ancaman | Lapisan Perlindungan yang Diterapkan |
| :--- | :--- |
| **System Prompt Override / Proxy Abuse** | Seluruh 10 `SYSTEM_PROMPT` dikunci di server (`api/_prompts.js`). Client hanya mengirim `method` allowlist; segala pesan `role: system / developer / tool` dari client **langsung ditolak (`HTTP 400`)**. |
| **Prompt Injection & Jailbreak (EN + ID)** | Deteksi pola *instruction override*, ekstraksi prompt/API key/`.env`, jailbreak (`DAN`, mode tanpa batas), *role hijacking*, *delimiter escape*, serta pembersihan invisible Unicode & token kontrol (`<\|im_start\|>`, `<<SYS>>`, `[INST]`). |
| **Indirect Prompt Injection via Gambar** | Input teks & instruksi pembacaan gambar dibungkus delimiter `<soal_pengguna>...</soal_pengguna>` disertai **Immutable Security Charter** agar teks di dalam gambar diperlakukan murni sebagai data soal SPK. |
| **SSRF via URL Gambar Multimodal** | `image_url` **hanya menerima** `data:image/(png\|jpeg\|jpg\|webp\|gif);base64,...` (maks 1 gambar, ~6MB). URL eksternal/internal (`http://169.254.169.254/...`) langsung diblokir. |
| **XSS via Output Markdown / AI** | Pertahanan ganda: stripping tag berbahaya di server (`sanitizeModelOutput`) **+** **Strict DOM Allowlist Sanitizer** di frontend (`sanitizeMarkdownHtml`) sebelum render, serta KaTeX `trust: false, maxExpand: 200`. |
| **Kebocoran API Key & Error Internal** | Output AI dipindai untuk me-redact secret dari `process.env` dan mencegah kebocoran charter internal. Error upstream disanitasi agar tidak membocorkan detail backend. |
| **Spam, DoS, & Quota Drain** | Sliding-window rate limiter per IP untuk `/api/chat` (default 20 req/menit, 120 req/jam) dan cooldown anti-amplifikasi untuk `/api/models?refresh=1` (default 3 menit). |
| **CSRF, Clickjacking, & Kebocoran File** | Strict CORS/Origin check, HTTP Security Headers + **Content-Security-Policy (CSP)**, serta blokir akses statis (`404`) ke `server.js`, `api/*`, `.env`, `package.json`, dan seluruh dotfiles di server lokal. |

---

## 🚀 Cara Menjalankan

### Opsi 1 — Kalkulator Saja (Tanpa AI Chat)
Buka `index.html` langsung di browser atau melalui Laragon / XAMPP / Live Server. Tidak memerlukan `npm install`.

### Opsi 2 — Lengkap dengan AI Chat (Development Lokal)

1. **Clone repository & install dependencies:**
   ```bash
   git clone https://github.com/Tomi-012/SPK-Calculator.git
   cd SPK-Calculator
   npm install
   ```

2. **Buat file `.env` dari template `.env.example`:**
   ```bash
   cp .env.example .env
   ```
   > **Catatan:** File `.env` otomatis di-ignore oleh Git (`.gitignore`) agar API key tidak pernah ikut ter-commit.

3. **Isi minimal satu API key provider AI di `.env`:**
   ```env
   PORT=3000

   # Contoh Built-in Provider (aktifkan yang kamu miliki)
   ROUTER_API_KEY=sk-...
   ALIBABA_API_KEY=sk-...
   GLM_API_KEY=...

   # Contoh Tambah Provider OpenAI-Compatible Lain Secara Dinamis (mis. Groq / OpenRouter)
   AI_PROVIDER_GROQ_NAME=Groq
   AI_PROVIDER_GROQ_BASE_URL=https://api.groq.com/openai/v1
   AI_PROVIDER_GROQ_API_KEY=gsk_...
   AI_PROVIDER_GROQ_PRIORITY=15
   ```

4. **Jalankan server development:**
   ```bash
   npm run dev
   ```

5. **Buka di browser:**
   ```
   http://localhost:3000
   ```
   Saat pertama kali dijalankan, server otomatis menarik & memverifikasi model siap pakai dari seluruh provider aktif, lalu menyimpannya ke `.cache/models-cache.json`.

---

## ☁️ Deploy ke Vercel

1. Import repository ini ke **Vercel**.
2. Buka **Project Settings → Environment Variables**, lalu tambahkan variabel sesuai [`.env.example`](.env.example):
   - Minimal satu provider key (`ROUTER_API_KEY`, `ALIBABA_API_KEY`, `GLM_API_KEY`, atau pola `AI_PROVIDER_<SLUG>_BASE_URL` + `AI_PROVIDER_<SLUG>_API_KEY`).
   - *(Opsional)* `ALLOWED_ORIGINS` — daftar custom domain tambahan dipisah koma (same-origin & localhost sudah diizinkan otomatis).
3. Klik **Deploy**. Endpoint `/api/models` dan `/api/chat` otomatis berjalan sebagai Vercel Serverless Functions sesuai [`vercel.json`](vercel.json), dan file lokal (`.env`, `.cache`, `server.js`, `docs/`) otomatis dikecualikan melalui [`.vercelignore`](.vercelignore).

### Ringkasan Environment Variables

| Variabel | Wajib | Default | Fungsi |
| :--- | :-: | :--- | :--- |
| `ROUTER_API_KEY` | Opsional* | — | API key 9Router (`ROUTER_BASE_URL` opsional) |
| `ALIBABA_API_KEY` | Opsional* | — | API key Alibaba DashScope (`ALIBABA_BASE_URL` opsional) |
| `GLM_API_KEY` | Opsional* | — | API key GLM Z.AI (`GLM_BASE_URL` & `GLM_MODELS_URL` opsional) |
| `AI_PROVIDER_<SLUG>_*` | Opsional* | — | Tambah provider OpenAI-compatible apa pun (`NAME`, `BASE_URL`, `API_KEY`, `PRIORITY`) |
| `AI_PROVIDERS` | Opsional* | — | Alternatif daftar provider dalam format JSON array |
| `VERIFY_MODELS` | Tidak | `true` | Verifikasi kesiapan tiap model & ukur latency sebelum disimpan |
| `MODELS_CACHE_TTL_MS` | Tidak | `21600000` | Durasi cache daftar model di server (6 jam) |
| `RATE_LIMIT_CHAT_PER_MIN` | Tidak | `20` | Batas request `/api/chat` per IP per menit |
| `RATE_LIMIT_CHAT_PER_HOUR` | Tidak | `120` | Batas request `/api/chat` per IP per jam |
| `RATE_LIMIT_MODELS_REFRESH_COOLDOWN_MS` | Tidak | `180000` | Cooldown minimal antar force-refresh `/api/models?refresh=1` (3 menit) |
| `ALLOWED_ORIGINS` | Tidak | — | Origin tambahan yang diizinkan mengakses API (dipisah koma) |

*\*Minimal satu provider AI harus dikonfigurasi agar fitur AI Chat aktif.*

---

## 🔌 API Reference

| Endpoint | Method | Deskripsi |
| :--- | :---: | :--- |
| `/api/models` | `GET` | Mengembalikan katalog provider & model chat/vision terverifikasi dari cache (atau tarik live bila cache belum ada). |
| `/api/models?refresh=1` | `GET` | Memaksa sinkronisasi & verifikasi ulang model terbaru dari seluruh provider aktif (dilindungi cooldown). |
| `/api/chat` | `POST` | Proxy chat AI yang sudah diamankan. Menerima `{ provider, model, method, messages, max_tokens, temperature }` tanpa `role: system` dari client. |

---

## 📁 Struktur Proyek

```text
SPK-Calculator/
├── index.html                  # Halaman utama & pemilihan 10 metode SPK
├── style.css                   # Tema "Kalkulator Mekanik + Struk" (graphite + amber)
├── chat-style.css              # Styling halaman AI Chat & dropdown model
├── chat-ai.js                  # Core AI Chat (dynamic catalog, Smart Auto, DOM XSS sanitizer)
├── donate.js                   # Modal donasi QRIS DANA (canvas-rendered)
├── pwa.js / sw.js              # Registrasi PWA & Service Worker (skip /api/*)
├── manifest.json               # Web App Manifest
├── server.js                   # Local dev server (Express + static guard + AI proxy)
├── vercel.json                 # Routing & HTTP Security Headers / CSP untuk Vercel
├── .env.example                # Template konfigurasi environment variables
├── api/
│   ├── _providers.js           # Dynamic provider registry, model filter, live probe, & cache
│   ├── _prompts.js             # 10 SPK system prompts + Immutable Security Charter (server-only)
│   ├── _security.js            # Prompt-injection shield, SSRF guard, rate limiter, output filter
│   ├── models.js               # Vercel Serverless Function: GET /api/models
│   └── chat.js                 # Vercel Serverless Function: POST /api/chat
├── methods/
│   ├── <metode>.html / .js     # Kalkulator SPK untuk 10 metode (SAW, WP, AHP, ..., SMART)
│   └── <metode>-ai.html        # Halaman AI Chat untuk 10 metode (tanpa hardcode model/prompt)
└── img/                        # Ikon aplikasi & aset statis
```

---

## 🛠️ Stack Teknologi

- **Frontend**: HTML5, Vanilla JavaScript (ES6+), CSS3, [Marked](https://marked.js.org/), [KaTeX](https://katex.org/) — tanpa framework berat.
- **Backend**: Node.js, Express (`server.js` untuk lokal), Vercel Serverless Functions (`api/*.js` untuk production).

---

## 📄 Lisensi & Kredit

Dibuat oleh **Mas Tomi** © 2026 — Dirilis di bawah [MIT License](LICENSE).
