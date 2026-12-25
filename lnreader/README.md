# Plugin LNReader Dg

Repository plugin LNReader pribadi milik Dg, mengikuti quickstart resmi
lnreader-plugins: sumber TypeScript di `plugins/chinese/czbooks.ts`,
hasil JavaScript di `.js/src/plugins/chinese/czbooks.js`, dan manifest
di `.dist/plugins.min.json`.

URL repository untuk ditempel di LNReader:

```text
https://raw.githubusercontent.com/sragendg/website/main/lnreader/plugins.min.json
```

Cara pasang singkat:
1. Buka LNReader, masuk Settings, lalu Repos.
2. Tempel URL di atas dan refresh sources.
3. Kembali ke Browse, cari `Czbooks` atau `FenriRealm`, lalu pasang. Manifest memakai
   lang `Bahasa Indonesia` agar plugin tidak tersembunyi filter bahasa,
   walaupun isi czbooks berbahasa Mandarin dan FenriRealm berbahasa Inggris.

Plugin tersedia: Czbooks 小說狂人 (https://czbooks.net/) untuk katalog,
pencarian, detail, dan chapter publik. Plugin hanya membaca halaman
publik dan tidak melewati paywall, login, atau captcha. Hormati hak
cipta dan syarat layanan situs sumber.

Plugin tersedia juga: FenriRealm (https://fenrirealm.com/) untuk katalog,
pencarian, detail, dan chapter publik. Bila situs meminta verifikasi
akses, plugin melaporkan error dan chapter dibuka di situs resmi.
