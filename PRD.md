# Product Requirements Document (PRD): SPK-SAW Web Calculator

## 1. Ringkasan Proyek
Aplikasi web ini adalah alat kalkulator untuk membantu menyelesaikan perhitungan **Sistem Pendukung Keputusan (SPK)** menggunakan metode **Simple Additive Weighting (SAW)**. Fokus utama aplikasi adalah memberikan hasil yang transparan dengan menampilkan log perhitungan detail langkah demi langkah, sesuai dengan standar pengerjaan tugas kuliah.

---

## 2. Fitur Pengguna (Functional Requirements)

### 2.1 Konfigurasi Input Dinamis
* **Input Alternatif (A):** User dapat menentukan jumlah alternatif (Contoh: A1, A2, A3, dst).
* **Input Kriteria (C):** User dapat menentukan jumlah kriteria (Contoh: C1, C2, C3, dst).
* **Penamaan Kriteria:** Form untuk mengisi nama kriteria secara spesifik (Contoh: Harga, Kualitas, Jarak).

### 2.2 Logika Sifat Kriteria & Bobot
* **Auto-Detect Sifat:** Sistem otomatis mendeteksi tipe kriteria:
    * **Cost:** Jika nama kriteria mengandung kata "Harga", "Biaya", "Jarak", "Waktu".
    * **Benefit:** Jika nama kriteria mengandung kata "Kualitas", "Kapasitas", "Layanan", "Stok".
    * *Manual Override:* User dapat mengubah pilihan otomatis melalui dropdown/toggle.
* **Input Bobot:** Form input nilai bobot untuk setiap kriteria.
* **Validasi Bobot:** Sistem memiliki validasi ketat di mana **Total Bobot harus = 1.0**. Jika tidak, tombol "Hitung" akan dinonaktifkan atau memunculkan peringatan.

### 2.3 Matriks Keputusan (Input Nilai)
* Tabel input dinamis yang menyesuaikan dengan jumlah Alternatif dan Kriteria yang telah ditentukan.
* Input hanya menerima angka (numeric) dengan dukungan angka desimal.

### 2.4 Output & Transparansi Perhitungan
* **Tabel Matriks Normalisasi (R):** Menampilkan hasil pembagian berdasarkan rumus Benefit ($x / max$) atau Cost ($min / x$).
* **Detail Langkah Perhitungan:** Menampilkan teks proses perkalian bobot dengan nilai normalisasi untuk setiap alternatif.
    * *Format:* $A1 = (r_{11} \times w_1) + (r_{12} \times w_2) + \dots + (r_{1n} \times w_n)$
* **Ranking Akhir:** Tabel hasil akhir yang diurutkan dari nilai preferensi tertinggi ke terendah.

---

## 3. Kebutuhan Teknis (Technical Requirements)

### 3.1 Stack Teknologi (Rekomendasi)
* **Frontend:** React.js, Vue.js, atau HTML/Vanilla JavaScript.
* **Styling:** Tailwind CSS untuk tampilan yang bersih dan responsif.
* **Deployment:** Dapat dijalankan secara lokal (.html file) atau di-deploy ke Vercel/Netlify.

### 3.2 Batasan Data (Constraints)
* **Presisi Angka:** Semua hasil perhitungan harus dibulatkan menjadi **4 angka di belakang koma** (Contoh: 0.8333).
* **Responsivitas:** Tabel harus bisa di-*scroll* secara horizontal jika jumlah kriteria terlalu banyak pada tampilan mobile.

---

## 4. Alur UI (User Interface)
1. **Layar Awal:** Input jumlah A dan C.
2. **Layar Konfigurasi:** Mengisi nama kriteria, menentukan Cost/Benefit, dan mengisi bobot.
3. **Layar Input Matriks:** Mengisi nilai/skor untuk setiap alternatif.
4. **Layar Hasil:** Menampilkan tabel normalisasi, log perhitungan detail, dan tabel ranking akhir.

---

## 5. Kriteria Keberhasilan (Acceptance Criteria)
* Sistem berhasil menghitung nilai akhir yang sama persis dengan perhitungan manual pada gambar referensi.
* Detail perkalian bobot muncul dengan jelas sehingga user tahu darimana hasil akhir berasal.
* Validasi bobot bekerja dengan benar (tidak bisa lanjut jika total $\neq$ 1).