#!/usr/bin/env node
/* =============================================================
   tools/versi-js.js
   -------------------------------------------------------------
   Memberi / memperbarui parameter versi pada setiap tautan
   <script src="js/....js"> di semua halaman HTML:

       <script src="js/store.js?v=3f2a91c8d0"></script>

   Angka versi = potongan hash ISI file JS yang dipakai halaman.
   Jadi:
     - versi otomatis berubah begitu isi file JS berubah,
     - versi tidak berubah (tidak ada diff) bila JS tidak disentuh.

   Pemakaian:
       node tools/versi-js.js          perbarui semua halaman
       node tools/versi-js.js --cek    hanya periksa; exit 1 bila usang

   Skrip ini dipanggil otomatis oleh hook pre-commit
   (.githooks/pre-commit), jadi tidak perlu menaikkan versi manual.
   ============================================================= */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..');
const hanyaCek = process.argv.includes('--cek');
const polaTautan = () => /src="(js\/[^"?]+\.js)(?:\?v=[^"]*)?"/g;

const halaman = fs.readdirSync(ROOT).filter(f => f.endsWith('.html')).sort();
if (!halaman.length) {
    console.error('Tidak ada file .html di ' + ROOT);
    process.exit(1);
}

/* 1. Kumpulkan semua file js/*.js yang dirujuk halaman */
const dipakai = new Set();
for (const h of halaman) {
    const isi = fs.readFileSync(path.join(ROOT, h), 'utf8');
    for (const m of isi.matchAll(polaTautan())) dipakai.add(m[1]);
}
if (!dipakai.size) {
    console.error('Tidak ada tautan js/*.js yang ditemukan di halaman HTML.');
    process.exit(1);
}

/* 2. Hitung versi dari isi file (urut nama file agar hasilnya stabil).
   Akhir baris dinormalkan ke LF supaya hash tidak berubah hanya karena
   checkout CRLF di Windows. */
const hash = crypto.createHash('sha1');
for (const rel of [...dipakai].sort()) {
    const p = path.join(ROOT, rel);
    const isi = fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '';
    hash.update(rel + '\u0000');
    hash.update(isi.replace(/\r\n/g, '\n'));
}
const versi = hash.digest('hex').slice(0, 10);

/* 3. Tulis versi ke setiap tautan */
const berubah = [];
for (const h of halaman) {
    const p = path.join(ROOT, h);
    const lama = fs.readFileSync(p, 'utf8');
    const baru = lama.replace(polaTautan(), (_, file) => `src="${file}?v=${versi}"`);
    if (baru !== lama) {
        berubah.push(h);
        if (!hanyaCek) fs.writeFileSync(p, baru);
    }
}

if (hanyaCek) {
    if (berubah.length) {
        console.error('Versi JS usang di: ' + berubah.join(', ') + ' — jalankan: node tools/versi-js.js');
        process.exit(1);
    }
    console.log('Versi JS sudah sinkron (?v=' + versi + ').');
} else if (berubah.length) {
    console.log('Versi JS diperbarui ke ?v=' + versi + ' di: ' + berubah.join(', '));
} else {
    console.log('Versi JS sudah sinkron (?v=' + versi + '), tidak ada yang diubah.');
}
