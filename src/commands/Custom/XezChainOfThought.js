'use strict';

const { XezRich } = require('../../lib/XezRich');

module.exports = {
    name: 'XezChainOfThought',
    aliases: [],
    description: 'Custom Typename Chain-of-Thought Step Primitive untuk alur penalaran AI — Unquoted',
    ownerOnly: true,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'help' || sub === 'info' || sub === 'menu') {
            const menuText = [
                '╭─「 *XEZ CHAIN OF THOUGHT COMPONENT* 」',
                '│',
                '│ *Section*   : `XezChainOfThought`',
                '│ *Layout*    : `XezSingleLayout`',
                '│ *Primitive* : `XezChainOfThought`',
                '│',
                '│ *Deskripsi:*',
                '│ Komponen alur penalaran bertahap (Chain-of-Thought Reasoning)',
                '│ untuk memaparkan transparansi logika pemecahan masalah model AI.',
                '│',
                '│ *Format Penggunaan:*',
                '│ • `.XezChainOfThought all` — Alur 3 tahap penalaran sistematis',
                '│ • `.XezChainOfThought logic` — Penalaran logika penyelesaian masalah',
                '│ • `.XezChainOfThought math` — Alur pembuktian matematika',
                '╰──────────────────────────────'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '🔗', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText });
        }

        try {
            await sock.sendMessage(from, { react: { text: '🧠', key: msg.key } }).catch(() => {});

            const rich = new XezRich(sock);
            rich.addXezText('*Alur Penalaran Model AI (Chain-of-Thought):*');

            if (sub === 'math') {
                rich.addXezChainOfThought('Langkah 1: Identifikasi variabel persamaan & konstanta', { step: 1, status: 'COMPLETED' });
                rich.addXezChainOfThought('Langkah 2: Terapkan transformasi aljabar linear', { step: 2, status: 'COMPLETED' });
                rich.addXezChainOfThought('Langkah 3: Hitung nilai determinan & verifikasi solusi', { step: 3, status: 'IN_PROGRESS' });
            } else {
                rich.addXezChainOfThought('Langkah 1: Parsing struktur skema & validasi tipe', { step: 1, status: 'COMPLETED' });
                rich.addXezChainOfThought('Langkah 2: Menghitung Java String.hashCode() collision', { step: 2, status: 'COMPLETED' });
                rich.addXezChainOfThought('Langkah 3: Perenderan Unified Response & Micro-Poke 150ms', { step: 3, status: 'IN_PROGRESS' });
            }

            await rich.send(from);
        } catch (err) {
            console.error('[XezChainOfThought] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal merender XezChainOfThought: ${err.message}` }).catch(() => {});
        }
    }
};
