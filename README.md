# Base XezBOT (WhatsApp Bot)

Base WhatsApp Bot modular berbasis `@whiskeysockets/baileys` (v7) dengan dukungan **Rich UI (`AIRich`, `ButtonV2`, `A2UI`, `FOA`, dan 49 `Original` GenAI Primitives)**, multi-session, pairing code & QR, serta auto-loader command.

## Fitur Utama
- **Auto-Loader Command**: Tambah file `.js` di `src/commands/<kategori>/` dan command langsung terbaca tanpa edit handler.
- **Rich UI Suite (Native + 1-File Template)**:
  - **Template Praktis** ([`src/lib/richTemplate.js`](src/lib/richTemplate.js)): Satu file lengkap untuk memanggil semua jenis Rich UI (`sendRichText`, `sendRichTable`, `sendRichCode`, `sendRichLatex`, `sendRichThinking`, `sendRichImage`, `sendRichProductCard`, `sendRichButtons`, `sendRichCarousel`, `sendRichList`, `createRich`, `sendA2UI`).
  - **82 Original GenAI/FOA Primitives** (`src/commands/Original/`): `GenAI*Primitive`, `GenAI*ViewModel`, `FOA*`.
  - **Rich Helpers**: `listrich`, `listoriginal`, `richdemo`, `heading`, `latex`, `code`, `thinking`, `thinking2`, `a2u`, `a2u-2`, `view-card`, `copyui`, `gaicep`, `label`, `foa-*`.
- **Command Bawaan & Unik**:
  - **General**: `menu`, `ping`, `info`, `owner`, `owner2`, `owner3`, `sf`, `on`, `off`, `del`, `cancel`
  - **Group**: `tagall`, `hidetag`, `ftag`, `kick`, `kickall`, `add`, `promote`, `demote`, `infogc`, `botjoin`, `gc`, `chm`, `tes-spr`
  - **Tools**: `sticker`, `smeme`, `brat`, `tts`, `ssweb`, `ai`, `pdf`, `tgs`, `remini`, `unblur`, `stalkff`, `stalkml`, `lens`, `crm`, `insp`, `addnode`, `$` / `$$` (`runcrm`), `eval` / `eval2` (`>` / `-->`)
  - **Downloader**: `aio`, `ytconv`, `tiktok` (`tt`), `yt`, `ig`, `fbdl`, `x`, `tourl`, `yts`, `mediafire`, `spotify`
  - **Status & Ads**: `swgc` (`swgc0`–`swgc6`, `swgc-custom`, `swgcv4`, `swgc-debug*`), `ads` (`ads0`–`ads4`, `adshack`, `ads-label`)
  - **Fun**: `gacha`, `slots`, `slot2`, `slot3`
- **Multi-Session & Private Mode**: Mendukung `--session=auth_session_2` dan `--private`.

## Instalasi

```bash
git clone https://github.com/Xez0/XezBOT-Base_Whatsapp.git
cd XezBOT-Base_Whatsapp
npm install
cp .env.example .env
```

Edit `.env` dan isi `OWNER_NUMBERS` dengan nomor WhatsApp kamu (format `628...`), lalu jalankan:

```bash
npm start
```

> Catatan: Fitur stiker/audio (`sticker`, `smeme`, `tts`) membutuhkan `ffmpeg` terpasang di sistem.

## Cara Menambah Command Baru

Buat file baru di `src/commands/tools/halo.js`:

```js
module.exports = {
    name: 'halo',
    aliases: ['hi'],
    category: 'tools',
    description: 'Menyapa pengguna',
    async execute({ sock, msg, from, args }) {
        await sock.sendMessage(from, { text: `Halo! Argumen: ${args.join(' ') || '-'}` }, { quoted: msg });
    }
};
```
