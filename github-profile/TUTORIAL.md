# Cara Memasang Dashboard di Profil Utama GitHub

1. **Buat repository khusus** di akun GitHub Anda:
   - Buka https://github.com/new
   - Pada kolom **Repository name**, ketik persis sama dengan username Anda: **`radelarvino`**
   - Pilih **Public** (wajib agar tampil di halaman profil utama).
   - Jangan centang apa pun atau boleh centang *Add a README file* (nanti akan kita timpa).
   - Klik **Create repository**.

2. **Upload file dari folder `github-profile/`**:
   - Di halaman repo `radelarvino/radelarvino`, klik **Add file → Upload files**.
   - Upload `README.md` dari folder `github-profile/`.
   - Upload folder **`assets/`** (yang berisi `banner.svg` dan `divider.svg`) ke root repository yang sama.
   - Pastikan struktur akhir di GitHub seperti ini:
     ```text
     radelarvino/
     ├── README.md
     └── assets/
         ├── banner.svg
         └── divider.svg
     ```
   - Klik **Commit changes**.

3. **Selesai — Cek Profil Utama**:
   - Buka **`https://github.com/radelarvino`**.
   - GitHub otomatis menampilkan `README.md` lengkap dengan banner animasi **RA × Libra** serta kartu statistik tema kobalt-sian-emas tepat di atas bagian *Pinned repositories*.

4. *(Opsional)* **Atur Pinned Repositories**:
   - Di halaman profil Anda, klik **Customize your pins**.
   - Pilih 6 proyek unggulan: `undangan-instant`, `photobox`, `finsight`, `Vincode-QR-Generator`, `Administration-employee`, dan `Project-01`.
