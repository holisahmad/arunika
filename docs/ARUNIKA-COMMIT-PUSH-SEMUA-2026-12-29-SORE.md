# Commit dan Push Semua Arunika 2026-12-29 Sore

Perintah Cak Holis: commit dan push semua.

## Wajib

- Periksa `git status --short`, `git diff --stat`, dan daftar file belum terlacak.
- Audit secret sebelum commit: jangan commit `.env`, token, password, kunci Xendit, kredensial, storage pribadi, database, atau file lokal sensitif. `.env.example` hanya placeholder.
- Jalankan typecheck, seluruh test, dan build bila belum bersih pada working tree final.
- Commit semua perubahan project yang memang hasil pekerjaan Arunika: panduan keputusan deploy, audit/perbaikan anti-fraud, penggantian slot menjadi mitra, perbaikan selisih Developer, payment gateway otomatis, dokumentasi terkait, dan perubahan sah lain yang sudah diterima.
- Boleh beberapa commit logis atau satu commit besar yang rapi; pesan commit jelas Bahasa Indonesia/Inggris teknis.
- Push ke `origin main` memakai akun GitHub `holisahmad` saat popup login muncul. Jangan memakai token.
- Verifikasi `git status` bersih dan `main` up to date dengan `origin/main`.
- Laporkan hash commit, pesan commit, jumlah file, hasil audit secret, typecheck/test/build, dan bukti push.
- Jangan deploy.
