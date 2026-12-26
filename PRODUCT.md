# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Static HTML/CSS + vanilla JavaScript. Optional Node/Express backend for AI chat (server.js / api/chat.js). No framework.

## Users

Mahasiswa Indonesia yang mengerjakan tugas kuliah Sistem Pendukung Keputusan (SPK). Mereka butuh menghitung peringkat alternatif dengan berbagai metode (SAW, WP, AHP, TOPSIS, MOORA, VIKOR, PROMETHEE, ELECTRE, WASPAS, SMART) dan melihat log perhitungan langkah demi langkah.

## Product Purpose

Kalkulator SPK multi-metode yang transparan dan akurat. Setiap metode menghasilkan log perhitungan detail langkah demi langkah sehingga mahasiswa bisa memahami proses, bukan hanya hasil akhir.

## Positioning

Satu aplikasi yang mencakup 10 metode SPK populer dengan log perhitungan transparan. Tidak perlu pindah aplikasi untuk membandingkan metode.

## Operating Context

- Mahasiswa mengerjakan tugas SPK individual atau kelompok
- Sering membandingkan hasil antar metode
- Butuh log perhitungan untuk laporan tugas
- Akses dari laptop dan HP (mobile-first penting)
- Bahasa Indonesia

## Capabilities and Constraints

- 10 metode SPK: SAW, WP, AHP, TOPSIS, MOORA, VIKOR, PROMETHEE, ELECTRE, WASPAS, SMART
- Setiap metode: 3 langkah (Konfigurasi → Input Data → Hasil)
- AI Chat per metode untuk tanya soal SPK
- Fitur donasi via QRIS DANA (canvas-rendered, anti klik kanan)
- PWA installable
- **JANGAN mengubah logika JavaScript, ID elemen yang dipakai JS, atau alur langkah 1-2-3**

## Brand Commitments

- Nama: SPK Calculator
- Sub: Sistem Pendukung Keputusan
- Credit: Mas Tomi (© 2026)
- Logo: img/icon-spk.PNG
- Identitas visual: tema "Kalkulator Mekanik + Struk" — graphite gelap sebagai bodi mesin, panel kertas struk untuk log perhitungan, aksen amber; dipilih user untuk rombak total

## Evidence on Hand

- Repository: C:\laragon\www\SPK-Calculator
- Landing: index.html
- Method pages: methods/{saw,wp,ahp,topsis,moora,vikor,promethee,electre,waspas,smart}.html
- AI chat pages: methods/*-ai.html
- Shared styles: style.css, chat-style.css
- Donate modal: donate.js
- QRIS DANA image: img/qris-dana.png (fallback)

## Product Principles

1. **Transparansi** — Log perhitungan langkah demi langkah adalah nilai utama
2. **Aksesibilitas akademik** — Mudah dipakai mahasiswa, bahasa Indonesia, mobile-friendly
3. **Konsistensi multi-metode** — Semua metode berbagi alur dan pola yang sama
4. **Presisi** — Perhitungan akurat, tidak ada rounding yang menyesatkan

## Accessibility & Inclusion

Belum ada requirement spesifik. Target: kontras cukup, navigasi keyboard, label yang jelas.
