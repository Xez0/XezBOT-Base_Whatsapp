# Base XezBOT (WhatsApp Bot)

Base WhatsApp Bot modular berbasis `@whiskeysockets/baileys` (v7) dengan dukungan **XezRich / AIRich / ButtonV2** UI builder, multi-session, pairing code & QR, serta auto-loader command.

## Fitur Utama
- **Auto-Loader Command**: Tambah file `.js` di `src/commands/<kategori>/` dan command langsung terbaca tanpa edit handler.
- **Rich UI Built-in**: `XezRich`, `AIRich`, `ButtonV2`, `SliderBuilder`, dan `interactive` (`sendButtons`, `sendList`).
- **Command Bawaan**:
  - **General**: `menu`, `ping`, `info`, `owner`, `on`, `off`, `del`
  - **Group**: `tagall`, `hidetag`, `kick`, `add`, `promote`, `demote`, `infogc`
  - **Tools**: `sticker`, `smeme`, `brat`, `tts`, `ssweb`, `ai`
  - **Rich Demo**: `listrich`, `richdemo`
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
