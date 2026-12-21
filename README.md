# Base XezBOT (WhatsApp Bot)

Base WhatsApp Bot modular berbasis `@whiskeysockets/baileys` (v7) dengan dukungan **Rich UI lengkap** (`AIRich`, `ButtonV2`, `SliderBuilder`, `A2UI`, `FOA`, 82 `Original` GenAI/FOA Primitives, dan 1-file template `richTemplate.js`), multi-session, pairing code & QR, serta auto-loader command (**215 command** siap pakai).

---

## Kebutuhan Sistem

### Wajib
* **Node.js `>= 18.0.0`** dan **npm**
* **Git**

### Opsional (Sesuai Fitur yang Dipakai)
* **`ffmpeg`**: wajib untuk fitur stiker, `smeme`, `brat`, `tts`, dan konversi audio `swgc`
* **`yt-dlp`**: opsional untuk beberapa jalur download di `yt` / `swgcv4`
* **`pm2`**: opsional untuk menjalankan bot 24/7 di VPS (`pm2 start src/index.js --name xezbot`)
* **`yt-search` & `@napi-rs/canvas`**: opsional hanya untuk mode render video YouTube di `swgcv4`

---

## Instalasi & Menjalankan Bot

1. **Clone repository & masuk ke folder proyek:**
   ```bash
   git clone https://github.com/Xez0/XezBOT-Base_Whatsapp.git
   cd XezBOT-Base_Whatsapp
   ```

2. **Install dependency:**
   ```bash
   npm install
   ```

3. **Salin dan atur file `.env`:**
   ```bash
   cp .env.example .env
   ```
   Edit `.env` lalu isi minimal `OWNER_NUMBERS` (tanpa `+` atau spasi, pisahkan koma jika lebih dari satu):
   ```env
   BOT_NAME=Base XezBOT
   OWNER_NAME=Owner
   OWNER_NUMBERS=6281234567890
   STICKER_PACK=Base XezBOT
   STICKER_AUTHOR=XezBOT
   TZ=Asia/Jakarta

   # Opsional (isi jika memakai fitur terkait)
   GEMINI_API_KEY=
   SERPAPI_API_KEY=
   IMGBB_API_KEY=
   SAVENOW_API_KEYS=
   ```

4. **Jalankan bot:**
   ```bash
   npm start
   ```

5. **Login WhatsApp (QR atau Pairing Code):**
   Saat pertama kali dijalankan, terminal akan meminta metode login:
   * Ketik `1` untuk **QR Code** (scan lewat menu *Perangkat Tertaut* di WhatsApp).
   * Ketik `2` untuk **Pairing Code**, masukkan nomor WA bot (`628...`), lalu masukkan kode 8 digit yang tampil di terminal.

### Opsi Menjalankan Lainnya
* **Mode Private (hanya merespons Owner):** `npm run start:private` atau `node src/index.js --private`
* **Multi-Session (lebih dari 1 nomor):** `node src/index.js --session=auth_session_2`
* **Development (auto-reload):** `npm run dev`

### Catatan Akses Grup (`.acc` & `.gc`)
* **Tidak wajib `.acc`**: Secara default, base langsung merespons pesan & command di semua chat maupun grup tanpa perlu persetujuan manual (kecuali jika dijalankan dengan flag `--private`).
* **Pengaturan per Grup (`.gc`)**: Owner dapat mengatur izin/opsi bot di grup tertentu menggunakan command `.gc` (ketik `.gc` di grup untuk melihat opsi yang tersedia).

---

## Daftar Fitur Utama

* **Auto-Loader Command** ([`src/commands/handler.js`](src/commands/handler.js)): Tambah file `.js` di `src/commands/<kategori>/` dan command langsung terbaca saat startup.
* **Rich UI Suite (Native + 1-File Template)**:
  * **Template Praktis** ([`src/lib/richTemplate.js`](src/lib/richTemplate.js)): Satu file untuk memanggil semua jenis Rich UI (`createRich`, `sendRichText`, `sendRichTable`, `sendRichCode`, `sendRichLatex`, `sendRichThinking`, `sendRichImage`, `sendRichProductCard`, `sendRichButtons`, `sendRichCarousel`, `sendRichList`, `sendA2UI`).
  * **82 Original GenAI/FOA Primitives** (`src/commands/Original/`): `GenAI*Primitive`, `GenAI*ViewModel`, `FOA*`.
  * **Rich Helpers**: `listrich`, `listoriginal`, `richdemo`, `heading`, `latex`, `code`, `thinking`, `thinking2`, `a2u`, `a2u-2`, `view-card`, `copyui`, `gaicep`, `label`, `color`, `ql`, `foa-*`.
* **Command Bawaan & Unik**:
  * **General**: `menu`, `ping`, `info`, `owner`, `owner2`, `owner3`, `sf`, `on`, `off`, `del`, `cancel`
  * **Group**: `tagall`, `hidetag`, `ftag`, `kick`, `kickall`, `add`, `promote`, `demote`, `infogc`, `botjoin`, `gc`, `chm`, `tes-spr` (`-announce`, `-hide`, `-only`), `sa`, `cm`, `cm2`
  * **Tools**: `sticker`, `smeme`, `brat`, `tts`, `ssweb`, `ai`, `pdf`, `tgs`, `remini`, `unblur`, `stalkff`, `stalkml`, `lens`, `crm`, `insp`, `addnode`, `$` / `$$` (`runcrm`), `eval` / `eval2` (`>` / `-->`), `stub`, `alert`, `notif`, `notif-ai`, `spack`, `view`, `tema`, `bubble`, `bubblegc`, `delm`, `fm`, `vot`, `pl`, `lm`, `table`, `ar`, `cat`, `ct`, `hl`, `st`, `rs`, `pay2`, `lws`, `lp`, `livelm`, `ces`, `setlabel`
  * **Services**: `am`, `netflix`, `primevideo`, `crunchyroll` *(kirim pesan privat/personalisasi per member via `tes-spr`)*
  * **Downloader**: `aio`, `ytconv`, `tiktok` (`tt`), `ttdesain`, `yt`, `ig`, `fbdl`, `x`, `tourl`, `yts`, `mediafire`, `spotify`
  * **Status & Ads**: `swgc` (`swgc0`–`swgc6`, `swgc-custom`, `swgcv4`, `swgc-debug*`), `ads` (`ads0`–`ads4`, `adshack`, `ads-label`)
  * **Fun**: `gacha`, `slots`, `slot2`, `slot3`

---

## Cara Menambah Command & Pakai Rich Template

### 1. Tambah Command Baru
Buat file baru, misalnya `src/commands/tools/halo.js`:

```js
module.exports = {
    name: 'halo',
    aliases: ['hi'],
    description: 'Menyapa pengguna',
    async execute({ sock, msg, from, args }) {
        await sock.sendMessage(from, { text: `Halo! Argumen: ${args.join(' ') || '-'}` }, { quoted: msg });
    }
};
```

### 2. Pakai `richTemplate.js`
```js
const rich = require('../../lib/richTemplate');

await rich.sendRichTable(sock, from, {
    title: '## Ringkasan Status',
    headers: ['Modul', 'Status'],
    rows: [['Bot', 'Aktif'], ['Rich UI', 'Siap']],
    footer: 'Base XezBOT',
    quoted: msg,
});
```
