# Aviation Exam & Knowledge Portal

Portal simulasi ujian dan latihan soal penerbangan berbasis web statis (HTML + Tailwind CSS + Vanilla JS) dengan bank soal modular per file JSON — siap di-host gratis di **GitHub Pages**.

## Struktur Proyek

```text
Class-Rating-Quiz/
├── index.html                    # Kerangka antarmuka utama
├── css/
│   └── style.css                 # Gaya tambahan & animasi
├── js/
│   ├── config.js                 # Konfigurasi modul, durasi, jumlah soal & link POH
│   └── app.js                    # Engine kuis (lazy-load JSON, timer, acak soal & opsi A/B/C/D)
├── data/                         # Bank soal terpisah per materi (JSON)
│   ├── aircraft/
│   │   ├── c208.json             # 100 soal Cessna 208B Grand Caravan
│   │   ├── seneca.json           # 150 soal Piper PA-34-220T Seneca V
│   │   └── archer3.json          # 100 soal Piper PA-28-181 Archer III (G1000)
│   ├── cpl.json                  # 387 soal Commercial Pilot License (CPL)
│   ├── ir.json                   # 98 soal Instrument Rating (IR-A)
│   └── knowledge/
│       ├── air-law.json          # 66 soal Air Law (CASR / DGCA Indonesia & ICAO)
│       └── agk.json              # 40 soal Aircraft General Knowledge (DGCA AGK 002)
├── scripts/
│   └── validate-questions.js     # Skrip validasi otomatis format & duplikasi soal
└── .github/workflows/
    └── validate.yml              # GitHub Actions untuk validasi otomatis saat push/PR
```

## Fitur Utama

- **Bank Soal Terpisah per Materi (JSON):** Soal dimuat otomatis sesuai modul yang dibuka (*lazy loading*), ringan dan mudah dirawat.
- **Acak Urutan Soal (Rotasi Anti-Pengulangan) & Pilihan Jawaban (A/B/C/D):**
  - Pengacakan memakai `crypto.getRandomValues` (Fisher-Yates) dan sistem rotasi deck (`localStorage`): contohnya pada CPL (387 soal, Exam 100 soal), Sesi 1, Sesi 2, dan Sesi 3 akan menarik soal-soal baru tanpa mengulang soal sesi sebelumnya hingga seluruh 387 soal habis terpakai, lalu otomatis mereset siklus dengan urutan acak baru.
  - Urutan opsi jawaban (A/B/C/D) diacak otomatis setiap sesi.
  - Opsi seperti *"All of the above"* / *"None of the above"* otomatis tetap diposisikan di urutan terakhir (D), sementara opsi lainnya tetap diacak.
  - Soal yang merujuk huruf opsi secara eksplisit (mis. *"Both 'A' and 'B' are correct"*) diberi flag `"shuffleOptions": false` agar urutan opsinya tidak berubah.
- **Dua Mode Belajar:** Simulasi Exam (berbatas waktu + evaluasi akhir) & Latihan Soal (30 soal acak + pembahasan langsung).
- **Validator Otomatis:** Jalankan `node scripts/validate-questions.js` untuk memastikan tidak ada JSON rusak, duplikasi soal, atau indeks jawaban salah.

## Cara Menambah Soal Baru

Buka file JSON materi yang sesuai di folder `data/`, lalu tambahkan objek baru ke dalam array:

```json
{
  "id": "C208-101",
  "q": "Pertanyaan Anda di sini?",
  "options": [
    "Pilihan A",
    "Pilihan B",
    "Pilihan C",
    "Pilihan D"
  ],
  "correct": 0,
  "exp": "Pembahasan teknis atau referensi POH/CASR."
}
```

> **Catatan:**
> - `correct` menggunakan indeks mulai dari `0` (`0` = A, `1` = B, `2` = C, `3` = D).
> - Opsional: tambahkan `"shuffleOptions": false` jika soal merujuk huruf opsi tertentu (misal *"Both A and B"*), atau `"image": "assets/images/nama-gambar.png"` jika ingin menampilkan ilustrasi/chart.

## GitHub Pages

Repositori ini dapat diakses langsung melalui GitHub Pages:
`https://symhafidh.github.io/Class-Rating-Quiz/`

Untuk memperbarui bank soal di masa depan:
1. Edit atau tambah file JSON di folder `data/`.
2. Jalankan `node scripts/validate-questions.js` untuk memastikan format JSON dan kunci jawaban valid.
3. Commit dan push ke branch `main` — GitHub Pages akan otomatis terbarui.
