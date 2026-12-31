<p align="center">
  <img src="assets/logo.png" alt="ESTER Logo" width="220" />
</p>

<h3 align="center">ESTER — Otomatisasi War KRS SIAKAD dengan Auto-OCR CAPTCHA</h3>

<p align="center">
  <img src="https://img.shields.io/badge/Kampus-UIN%20Malang-16a34a?style=flat-square" alt="UIN Malang" />
  <img src="https://img.shields.io/badge/Runtime-Node.js%20%2B%20Playwright-16a34a?style=flat-square" alt="Node.js + Playwright" />
  <img src="https://img.shields.io/badge/CAPTCHA-Auto%20OCR%20(ddddocr)-16a34a?style=flat-square" alt="Auto OCR" />
</p>

---

## Tentang ESTER

**ESTER** adalah alat CLI (*Command-Line Interface*) berbasis **Node.js + Playwright** untuk membantu mahasiswa **UIN Maulana Malik Ibrahim Malang** melakukan pemilihan mata kuliah (*War KRS*) di [SIAKAD UIN Malang](https://siakad.uin-malang.ac.id/) secara cepat, terstruktur, dan otomatis.

### Keunggulan Utama
- **Auto-Solve CAPTCHA (OCR Lokal)**: Membaca gambar CAPTCHA langsung dari DOM canvas, diproses dengan `sharp` + `ddddocr-node`, lalu menghitung operasi matematika secara otomatis tanpa perlu mengetik manual.
- **Login Background Tanpa Gangguan**: Proses login berjalan `headless` di background, menyimpan cookie sesi ke memori, lalu langsung menutup browser headless.
- **Mulai War KRS Tanpa Login Ulang**: Saat memilih **Mulai War KRS**, browser langsung terbuka dalam kondisi sudah login dan siap eksekusi.

> **Catatan Keamanan:**
> - NIM, PIN, dan cookie sesi hanya diproses secara lokal di perangkat Anda.
> - Folder `.auth/` dan `last-report.txt` dikecualikan di `.gitignore` agar kredensial pribadi tidak ikut terunggah.

---

## Fitur Utama

- **Dashboard CLI Interaktif (Tema Hijau)**: Navigasi panah atas/bawah tanpa kedip (*in-place redraw*), menampilkan tanggal WIB, status login, Nama & NIM otomatis, jumlah target, dan konfigurasi jeda.
- **Perintah Global `ester`**: Pasang global lewat `npm link` agar bisa dijalankan dari folder mana saja di terminal/CMD.
- **Input Target Massal & Preset Paket**: Mendukung banyak kode matakuliah sekaligus (`24060511D13, 24060511D16` dengan kelas cadangan `A/B`) serta preset paket (`utama`, `cadangan`, dll.).
- **Standby Timer WIB**: Hitung mundur presisi ke jam buka war (`HH:MM:SS` WIB), otomatis refresh halaman dan langsung eksekusi.
- **Tahan Lag & Rate-Limit**: Menggunakan *auto-wait* Playwright, jeda antar matkul + *random jitter*, *exponential backoff* saat retry, serta melewati matkul yang sudah diambil.
- **Laporan Akhir & Notifikasi Suara**: Menampilkan ringkasan **Berhasil**, **Sudah Diambil**, dan **Gagal/Penuh** di terminal dan `last-report.txt`.

---

## Instalasi & Cara Pakai

### Prasyarat
- **Node.js** v18+
- **Microsoft Edge** atau **Google Chrome** terpasang di Windows

### Langkah Pemasangan
```powershell
git clone <url-repo-ester-anda>
cd ESTER
npm install
npm link
```

### Menjalankan ESTER
Dari CMD / PowerShell di folder mana saja:
```powershell
ester
```

### Pengujian Lokal
```powershell
npm test
```
