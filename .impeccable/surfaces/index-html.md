---
version: 1
slug: "index-html"
primary_target: "index.html"
related_targets: ["methods/saw.html","methods/saw-ai.html","methods/ahp.html","methods/ahp-ai.html","methods/wp.html","methods/waspas.html","methods/moora.html","methods/vikor.html","methods/promethee.html","methods/electre.html","methods/smart.html","methods/topsis.html"]
---

# Surface brief: SPK Calculator — app-wide redesign

## Scope & mode

- Scope: seluruh aplikasi — landing (index.html), 10 halaman metode (methods/*.html), 10 halaman AI chat (methods/*-ai.html), donate modal, footer. Shared: style.css, chat-style.css, donate.js styles.
- Mode: Operate (pengunjung menyelesaikan tugas: pilih metode → input data → baca hasil/log; landing = pemilih metode).

## Audience, job, action, proof, constraints

- Audiens: mahasiswa Indonesia pengerjakan tugas SPK; akses dari laptop & HP; butuh log perhitungan untuk laporan.
- Job: pilih 1 dari 10 metode → isi kriteria/alternatif/matriks → baca peringkat + log langkah.
- Action utama: kartu metode (landing), tombol langkah (metode), kirim chat (AI).
- Proof: log perhitungan transparan langkah demi langkah — tampilkan struktur langkah sejak awal.
- Constraints (pinned): dark mode + aksen ungu/cyan dipertahankan; Inter + JetBrains Mono; TIDAK mengubah logika JS, ID elemen, nama class yang dipakai JS, atau alur step 1-2-3; semua halaman ikut sistem yang sama.

## Chosen direction & memorable moment

- World (pinned, diperluas): "Ledger Presisi" — meja hitung akademik. Angka selalu tabular mono; hairline rules; permukaan berlapis navy; violet = aksi, cyan = data/hasil.
- Signature move: "gauge langkah" — step indicator presisi dengan connector terisi penuh ketika selesai, angka mono, dan progress terbaca seperti meter.
- Memorable moment: tabel hasil dengan angka mono tabular + bar peringkat cyan yang menggambar dirinya saat hasil muncul.

## Unresolved decisions

- Tidak ada — brief terkunci oleh jawaban user (identitas dipertahankan, semua halaman, JS tidak disentuh).

## Direction contract

THESIS: Kalkulator SPK sebagai meja hitung presisi — setiap angka dalam mono tabular di atas hairline rules seperti buku besar, bukan dashboard kartu-kartu generik. Menolak susunan bawaan kategori: grid kartu ikon-teks seragam dan hero metric template.

OWN-WORLD: Ground ink navy berlapis (#070b14 → #0d1526 → kartu rgba putih 3-6%), hairline border rgba(255,255,255,.08), violet #8b5cf6 untuk aksi primer, cyan #22d3ee untuk data/hasil, amber/hijau/merah untuk status. Inter untuk UI, JetBrains Mono untuk SEMUA angka, input numerik, tabel, dan log. Radius 8/12/16. Bayangan offset lembut, bukan halo nol-offset. Ikon SVG stroke konsisten 2px.

STORY: Mahasiswa melihat 10 metode sebagai satu sistem teratur, memilih, mengisi matriks yang kolomnya rapi sejajar, lalu membaca hasil di tabel mono dengan peringkat berbar — yakin karena angka ditata seperti dokumen resmi, bukan gamifikasi.

FIRST VIEWPORT (landing): Header kaca sticky (logo + aksi Donate/Tanya-AI/GitHub). Hero: judul display 2 baris besar, deskripsi 65ch, di bawahnya grid pill/kartu metode 2 kolom (mobile 1) dengan aksen warna per metode dan panah; tanpa kicker, tanpa angka seksi. Aksi utama = kartu metode itu sendiri.

FORM: Extended incumbent world (pinned oleh brief) — kandidat #5 dari grounded list: "lembar kerja laboratorium terstruktur" (grid langkah horizontal, panel hasil lebar penuh, sidebar tidak ada). Seed key: 1d4e87f9.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance.
