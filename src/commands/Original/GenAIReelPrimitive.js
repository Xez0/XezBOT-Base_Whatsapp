'use strict';

/**
 * GenAIReelPrimitive.js — Typename Induk untuk Instagram / Video Reels Preview Card
 * Direktori: src/commands/Original/
 * Strict Case: .GenAIReelPrimitive
 */

const { AIRich } = require('../../lib/MessageBuilder');

const SAMPLE_IMAGE = 'https://i.ibb.co.com/LznHDrkh/Columbina.jpg';

module.exports = {
    name: 'GenAIReelPrimitive',
    aliases: [],
    description: 'Typename Induk: GenAIReelPrimitive (Official Meta AI Video Reels Preview Card)',
    ownerOnly: false,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'info' || sub === 'help' || sub === 'menu') {
            const menuText = [
                '*GENAI REEL PRIMITIVE*',
                'Typename: `GenAIReelPrimitive`',
                'Command Induk: `.GenAIReelPrimitive`',
                '',
                'Deskripsi:',
                'Komponen pratinjau video reels vertikal (9:16) resmi Meta AI dengan indikator durasi, thumbnail beresolusi tinggi, dan tautan aksi tonton langsung.',
                '',
                '*Daftar Sub-Command / Varian Anak:*',
                '• `.GenAIReelPrimitive all` — Kirim seluruh variasi kartu reels',
                '• `.GenAIReelPrimitive single` — Kartu reels tunggal profil terverifikasi',
                '• `.GenAIReelPrimitive carousel` — Varian multi-reels berdampingan'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '🎬', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText }, { quoted: msg });
        }

        try {
            await sock.sendMessage(from, { react: { text: '▶️', key: msg.key } }).catch(() => {});

            if (sub === 'all' || sub === 'carousel') {
                const rich = new AIRich(sock, { dynamic: false });
                rich.setFooter('GenAIReelPrimitive • Video Reels Collection');
                rich.addText('*Koleksi Reels Pilihan Meta AI:*\nSaksikan sorotan video vertikal resmi di bawah:');
                rich.addReel({
                    url: 'https://xezz.dev/reels/columbina-highlight',
                    thumbnail: SAMPLE_IMAGE,
                    caption: 'Columbina: The Damselette • Official Animation Spotlight',
                    duration: 45
                });
                rich.addReel({
                    url: 'https://xezz.dev/reels/xezbot-preview',
                    thumbnail: SAMPLE_IMAGE,
                    caption: 'XezBot Engine 2026: Fast, Secure & Anti-CRM Shielded',
                    duration: 30
                });
                await rich.send(from, { quoted: msg });
            } else {
                const rich = new AIRich(sock, { dynamic: false });
                rich.setFooter('GenAIReelPrimitive • Single Reel');
                rich.addText('*Pratinjau Video Reels:*\nVideo vertikal terverifikasi dari Instagram / Meta Platforms.');
                rich.addReel({
                    url: 'https://xezz.dev/reels/demo',
                    thumbnail: SAMPLE_IMAGE,
                    caption: 'XezBot Unified Response Primitive Reel Showcase',
                    duration: 60
                });
                await rich.send(from, { quoted: msg });
            }
        } catch (err) {
            console.error('[GenAIReelPrimitive] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal mengirim: ${err.message}` }, { quoted: msg });
        }
    }
};

