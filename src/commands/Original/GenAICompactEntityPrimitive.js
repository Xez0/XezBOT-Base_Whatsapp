'use strict';

/**
 * GenAICompactEntityPrimitive.js — Typename Induk untuk Meta AI Compact Entity Card
 * Direktori: src/commands/Original/
 * Strict Case: .GenAICompactEntityPrimitive
 */

const gaicepCommand = require('../rich/gaicep');

module.exports = {
    name: 'GenAICompactEntityPrimitive',
    aliases: [],
    description: 'Typename Induk: GenAICompactEntityPrimitive (Official Meta AI Compact Entity Card)',
    ownerOnly: false,

    async execute(ctx) {
        const { sock, from, msg, args = [] } = ctx;
        const sub = (args[0] || '').trim();

        // 1. Jika dipanggil tanpa argumen: Tampilkan Menu Informasi Typename Induk
        if (!sub || sub.toLowerCase() === 'info' || sub.toLowerCase() === 'help' || sub.toLowerCase() === 'menu') {
            const menuText = [
                '*GENAI COMPACT ENTITY PRIMITIVE*',
                'Typename: `GenAICompactEntityPrimitive`',
                'Command Induk: `.GenAICompactEntityPrimitive`',
                '',
                'Deskripsi:',
                'Komponen kartu ringkas entitas profil, media, dan interaksi resmi Meta AI WhatsApp.',
                '',
                '*Daftar Sub-Command / Varian Anak:*',
                '• `.GenAICompactEntityPrimitive all` — Kirim seluruh 12 varian kartu',
                '• `.GenAICompactEntityPrimitive page` — Kartu Official Page (Tombol Follow)',
                '• `.GenAICompactEntityPrimitive unfollow` — Kartu Official Page (Tombol Following)',
                '• `.GenAICompactEntityPrimitive group` — Komunitas / Grup (Tombol Join)',
                '• `.GenAICompactEntityPrimitive leave` — Komunitas / Grup (Tombol Joined)',
                '• `.GenAICompactEntityPrimitive person` — Profil Personal (Tombol Message)',
                '• `.GenAICompactEntityPrimitive event` — Kalender & Acara (Tombol Join Event)',
                '• `.GenAICompactEntityPrimitive unv` — Halaman Publik tanpa verified badge',
                '',
                '*Varian Primitive Terkait:*',
                '• `.GenAICompactEntityPrimitive prim` — Uji coba 7 primitive card lainnya',
                '• `.GenAICompactEntityPrimitive product` — Kartu E-Commerce / Katalog Toko',
                '• `.GenAICompactEntityPrimitive post` — Kartu Postingan Media Sosial Feed',
                '• `.GenAICompactEntityPrimitive reel` — Kartu Video Reels (9:16)',
                '• `.GenAICompactEntityPrimitive reminder` — Kartu Pengingat / Agenda Reminder',
                '• `.GenAICompactEntityPrimitive map` — Kartu Lokasi & Sitasi Pencarian',
                '• `.GenAICompactEntityPrimitive filelink` — Kartu Berkas Unduhan Dokumen',
                '• `.GenAICompactEntityPrimitive bloks` — Meta Bloks Declarative UI',
                '',
                '*Kustomisasi:*',
                '• `.GenAICompactEntityPrimitive card` — Kartu default profil Xez',
                '• `.GenAICompactEntityPrimitive test-all` — Kirim 12 Varian + 7 Primitive',
                '• `.GenAICompactEntityPrimitive Judul | Subtitle | Deskripsi` — Kustom teks',
                '• Flag opsional: `-forward=true/false`'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '💳', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText }, { quoted: msg });
        }

        // 2. Jika dipanggil dengan argumen: Teruskan ke engine implementasi gaicep
        return await gaicepCommand.execute(ctx);
    }
};

