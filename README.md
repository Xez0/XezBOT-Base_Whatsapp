# Base XezBOT (WhatsApp Bot)

Base WhatsApp Bot modular berbasis `@whiskeysockets/baileys` (v7) dengan dukungan **lengkap Rich UI (`XezRich`, `AIRich`, `ButtonV2`, `A2UI`, `FOA`, `Custom` 27 komponen & `Original` 49 komponen)**, multi-session, pairing code & QR, serta auto-loader command.

## Fitur Utama
- **Auto-Loader Command**: Tambah file `.js` di `src/commands/<kategori>/` dan command langsung terbaca tanpa edit handler.
- **Full Rich UI Suite**:
  - **27 Custom Xez Components** (`src/commands/Custom/`): `XezHeading`, `XezMarkdownText`, `XezCode`, `XezTable`, `XezLatex`, `XezProductCard`, `XezPost`, `XezReel`, `XezThinking`, `XezChainOfThought`, dll.
  - **49 Original GenAI/FOA Primitives** (`src/commands/Original/`): `GenAI*Primitive`, `GenAI*ViewModel`, `FOABloksPrimitive`, `FOATextPrimitive`.
  - **Rich Helpers**: `listrich`, `listcustom`, `listoriginal`, `richdemo`, `heading`, `latex`, `code`, `thinking`, `thinking2`, `a2u`, `view-card`, `copyui`, `gaicep`, `label`, `foa-*`.
- **Command Bawaan & Unik**:
  - **General**: `menu`, `ping`, `info`, `owner`, `on`, `off`, `del`
  - **Group**: `tagall`, `hidetag`, `kick`, `add`, `promote`, `demote`, `infogc`
  - **Tools**: `sticker`, `smeme`, `brat`, `tts`, `ssweb`, `ai`, `pdf`, `tgs`, `remini`, `unblur`, `stalkff`, `stalkml`
  - **Downloader**: `yts`, `mediafire`, `spotify`
  - **Fun**: `gacha`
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
