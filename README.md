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

## Alur Kerja & Flowchart

```mermaid
flowchart TD
    A["Jalankan perintah: ester"] --> B["Tampil Banner & Dashboard ESTER (Tema Hijau)"]
    B --> C{"Pilih Menu"}

    C -->|"1. Login SIAKAD"| D["Input / Pakai Riwayat NIM & PIN"]
    D --> E["Buka Browser Headless di Background"]
    E --> F["Auto-Solve CAPTCHA (Canvas + sharp + ddddocr-node)"]
    F --> G["Auto-deteksi Dashboard + Baca Nama & NIM"]
    G --> H["Simpan Cookie Sesi (storageState) & Tutup Browser Headless"]
    H --> C

    C -->|"2. Atur Target / Preset / Jeda"| I["Simpan ke config.json"]
    I --> C

    C -->|"3. Mulai War KRS"| J{"Set Jam Mulai War?"}
    J -->|"Ya"| K["Standby Countdown hingga HH:MM:SS WIB"]
    J -->|"Langsung"| L["Buka Browser + Suntik Cookie Sesi (Langsung Login)"]
    K --> L

    L --> M["Buka Menu Pemrograman KRS & Modal Tambah"]
    M --> N["Baca Tabel Matakuliah yang Diambil"]
    N --> O{"Kode Sudah Diambil?"}
    O -->|"Ya"| P["Skip Target"]
    O -->|"Belum"| Q["Cari Kode + Kelas & Klik Tambah"]

    Q --> R{"Cek Pop-up Toast Kanan Atas"}
    R -->|"Hijau (Sukses)"| S["Beep 1x + Tandai Berhasil"]
    R -->|"Merah (Penuh / Gagal)"| T["Coba Kelas Cadangan Berikutnya"]
    T -->|"Masih Ada"| Q
    T -->|"Habis"| U["Masuk Antrean Auto-Retry"]

    S --> V{"Masih Ada Target / Retry?"}
    P --> V
    U --> V
    V -->|"Ya (Delay + Backoff)"| M
    V -->|"Selesai"| W["Beep 2x + Tampil Laporan & Simpan last-report.txt"]
```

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
- Browser berbasis Chromium (**Microsoft Edge**, **Google Chrome**, **Brave**, **Opera**, **Vivaldi**, atau jalankan `npx playwright install chromium` jika tidak ada)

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
