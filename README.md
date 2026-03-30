# 📊 Sistem Pendukung Keputusan (SPK) - Metode SAW

Aplikasi web Kalkulator **Sistem Pendukung Keputusan (SPK)** menggunakan metode **Simple Additive Weighting (SAW)**. Aplikasi ini dirancang untuk memberikan transparansi perhitungan langkah demi langkah, sangat cocok untuk verifikasi tugas kuliah maupun presentasi akademik.

![SPK SAW Screenshot](https://via.placeholder.com/900x500.png?text=Modern+SPK+SAW+Calculator) <!-- Replace with actual screenshot later -->

## ✨ Fitur Utama

- **Langkah UI Wizard**: Tampilan modern 4 langkah (Konfigurasi, Bobot Kriteria, Matriks Penilaian, dan Hasil).
- **Auto-Detect Cost/Benefit**: Otomatis mendeteksi sifat Kriteria (Cost atau Benefit) berdasarkan nama kriteria yang diketik (misal: "Harga" otomatis terdeteksi sbg *Cost*, "Kualitas" sbg *Benefit*).
- **Distribusi Bobot Rata (Smart Autofill)**: Otomatis membagikan bobot dalam bentuk pecahan cantik (seperti 0.4, 0.25, 0.1) sehingga **total selalu genap 1.0**.
- **Mode Dual-Presisi Logika ⚙️**:
  - **Langkah Manual (Pemotongan 4 Desimal)**: Khusus mencocokkan perhitungan dengan cara tulisan/kertas manual mahasiswa. Di mana misal hasil `0.333333` dipotong baku (*truncate*) menjadi persis `0.3333`.
  - **Float Sistem Komputer**: Memanfaatkan akurasi maksimal Native 64-bit IEEE float milik sistem CPU (*Double Precision*) yang jauh lebih tinggi secara matematis.
- **Log Perhitungan Transparan**: Menyajikan baris detail pembagian (Nilai Normalisasi R) dan perkalian bobot (V) lengkap hingga angka terkecil.

## 🛠️ Stack Teknologi

- **Frontend**: HTML5, Vanilla JavaScript, CSS3
- **Design System**: Glassmorphism CSS, Dark Mode (Purple & Cyan Accents)
- **Zero Dependencies**: Aplikasi sangat ringan. Langsung bisa dijalankan tanpa perlu `npm install` atau Library Eksternal seperti React/Vue.

## 🚀 Cara Menjalankan

1. Clone repositori ini:
   ```bash
   git clone https://github.com/Tomi-012/Metode-SAW---Sistem-Pendukung-Keputusan-.git
   ```
2. Buka folder proyek.
3. Buka file `index.html` langsung di browser Anda (Chrome, Firefox, Safari).
   *(Boleh juga menggunakan ekstensi Live Server di VSCode, atau masuk root folder melalui Laragon / XAMPP).*

## 📝 Konfigurasi Lanjutan Presisi Akurat (Manual)
Secara bawaan (*default*), kalkulator menyala dalam mode **Presisi Langkah Manual**, yang akan mengabaikan sisa bilangan di belakang desimal poin ke-4, bukan melakukan pembulatan nilai ke atas.
Jika anda menginginkan kalkulator menghitung presisi sistem mutlak Float: Pada Langkah 1 (Konfigurasi Awal) $\rightarrow$ pilih Mode **"Float Sistem (Akurasi Tinggi Komputer)"**.

## 📄 Lisensi
[MIT License](LICENSE)
