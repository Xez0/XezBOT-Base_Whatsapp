'use strict';

/**
 * GenAIImaginePrimitive.js — Typename Induk untuk AI Image Generation Card
 * Direktori: src/commands/Original/
 * Strict Case: .GenAIImaginePrimitive
 */

const { AIRich } = require('../../lib/MessageBuilder');

const SAMPLE_IMAGE = 'https://i.ibb.co.com/LznHDrkh/Columbina.jpg';

module.exports = {
    name: 'GenAIImaginePrimitive',
    aliases: [],
    description: 'Typename Induk: GenAIImaginePrimitive (Official Meta AI Image Generation Card)',
    ownerOnly: false,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();
        const customPrompt = args.slice(1).join(' ').trim();

        if (!sub || sub === 'info' || sub === 'help' || sub === 'menu') {
            const menuText = [
                '*GENAI IMAGINE PRIMITIVE*',
                'Typename: `GenAIImaginePrimitive`',
                'Command Induk: `.GenAIImaginePrimitive`',
                '',
                'Deskripsi:',
                'Komponen pratinjau hasil generasi gambar kecerdasan buatan (Meta Imagine) dengan teks prompt, lencana AI, resolusi definisi tinggi, dan tautan aksi kanvas.',
                '',
                '*Daftar Sub-Command / Varian Anak:*',
                '• `.GenAIImaginePrimitive all` — Kirim seluruh variasi kartu Imagine',
                '• `.GenAIImaginePrimitive portrait` — Rasio potret vertikal (9:16)',
                '• `.GenAIImaginePrimitive landscape` — Rasio lanskap lebar (16:9)',
                '• `.GenAIImaginePrimitive prompt [teks]` — Kustom teks prompt kartu Imagine'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '🎨', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText }, { quoted: msg });
        }

        try {
            await sock.sendMessage(from, { react: { text: '🖼️', key: msg.key } }).catch(() => {});

            if (sub === 'all' || sub === 'portrait') {
                const rich = new AIRich(sock, { dynamic: false });
                rich.setFooter('GenAIImaginePrimitive • Meta Imagine Card');
                rich.addText('*Meta Imagine AI Generation:*\nKarya visual yang dihasilkan oleh generative artificial intelligence:');
                rich.addImagine({
                    url: SAMPLE_IMAGE,
                    prompt: 'Columbina in Celestial Palace, Genshin Impact, anime fantasy aesthetics, glowing light, 8k wallpaper',
                    action_url: 'https://xezz.dev'
                });
                await rich.send(from, { quoted: msg });
            } else if (sub === 'landscape') {
                const rich = new AIRich(sock, { dynamic: false });
                rich.setFooter('GenAIImaginePrimitive • Landscape');
                rich.addText('*Meta Imagine AI (Landscape 16:9):*');
                rich.addImagine({
                    url: SAMPLE_IMAGE,
                    prompt: 'Cinematic wide landscape of Snezhnaya palace with aurora borealis, ultra detailed',
                    action_url: 'https://xezz.dev'
                });
                await rich.send(from, { quoted: msg });
            } else {
                const rich = new AIRich(sock, { dynamic: false });
                rich.setFooter('GenAIImaginePrimitive • Custom Prompt');
                rich.addText('*Kustom Prompt Imagine:*');
                rich.addImagine({
                    url: SAMPLE_IMAGE,
                    prompt: customPrompt || 'Ethereal angelic maiden with closed eyes and intricate veil, high fantasy concept art',
                    action_url: 'https://xezz.dev'
                });
                await rich.send(from, { quoted: msg });
            }
        } catch (err) {
            console.error('[GenAIImaginePrimitive] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal mengirim: ${err.message}` }, { quoted: msg });
        }
    }
};

