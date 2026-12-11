'use strict';

const { XezRich } = require('../../lib/XezRich');

module.exports = {
    name: 'XezProgress',
    aliases: [],
    description: 'Custom Typename Bot Progress Status Primitive dengan icon spinner status — Unquoted',
    ownerOnly: true,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'help' || sub === 'info' || sub === 'menu') {
            const menuText = [
                '╭─「 *XEZ PROGRESS COMPONENT* 」',
                '│',
                '│ *Section*   : `XezProgress`',
                '│ *Layout*    : `XezSingleLayout`',
                '│ *Primitive* : `XezProgress`',
                '│',
                '│ *Deskripsi:*',
                '│ Komponen status progres bertahap dengan berbagai ikon aktivitas Meta AI',
                '│ (SEARCH, CODE, ANALYZE, DOWNLOAD, SYNC).',
                '│',
                '│ *Format Penggunaan:*',
                '│ • `.XezProgress all` — Demonstrasi seluruh variasi ikon aktivitas',
                '│ • `.XezProgress search` — Status pencarian data web',
                '│ • `.XezProgress code` — Status kompilasi / analisis skrip',
                '│ • `.XezProgress download` — Status pengunduhan berkas media',
                '│ • `.XezProgress <teks>` — Status progres kustom',
                '╰──────────────────────────────'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '⏳', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText });
        }

        try {
            await sock.sendMessage(from, { react: { text: '🔄', key: msg.key } }).catch(() => {});

            const rich = new XezRich(sock);

            if (sub === 'all') {
                rich.addXezProgress('Menelusuri indeks data Meta AI...', { icon: 'SEARCH' });
                rich.addXezProgress('Mengeksekusi analisis kode AST...', { icon: 'CODE' });
                rich.addXezProgress('Mengunduh aset media resolusi tinggi...', { icon: 'DOWNLOAD' });
            } else if (sub === 'search') {
                rich.addXezProgress('Menelusuri database sitasi global...', { icon: 'SEARCH' });
            } else if (sub === 'code') {
                rich.addXezProgress('Memverifikasi integritas hash bytecode DEX...', { icon: 'CODE' });
            } else if (sub === 'download') {
                rich.addXezProgress('Mengunduh payload biner terenkripsi...', { icon: 'DOWNLOAD' });
            } else {
                const text = args.join(' ').trim();
                rich.addXezProgress(text, { icon: 'SEARCH' });
            }

            await rich.send(from);
        } catch (err) {
            console.error('[XezProgress] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal merender XezProgress: ${err.message}` }).catch(() => {});
        }
    }
};
