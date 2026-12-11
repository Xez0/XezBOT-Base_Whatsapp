'use strict';

const { XezRich } = require('../../lib/XezRich');

module.exports = {
    name: 'XezSuggestionPill',
    aliases: [],
    description: 'Custom Typename Suggestion Pill Primitive untuk tombol opsi follow-up interaktif — Unquoted',
    ownerOnly: true,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'help' || sub === 'info' || sub === 'menu') {
            const menuText = [
                '╭─「 *XEZ SUGGESTION PILL COMPONENT* 」',
                '│',
                '│ *Section*   : `XezSuggestionPill`',
                '│ *Layout*    : `XezSingleLayout`',
                '│ *Primitive* : `XezSuggestionPill`',
                '│',
                '│ *Deskripsi:*',
                '│ Komponen tombol opsi interaktif berbentuk pill (kapsul) Meta AI',
                '│ untuk memberikan saran pertanyaan/aksi lanjutan kepada pengguna.',
                '│',
                '│ *Format Penggunaan:*',
                '│ • `.XezSuggestionPill all` — Demonstrasi opsi lanjutan umum AI',
                '│ • `.XezSuggestionPill tech` — Saran opsi tindak lanjut teknis',
                '│ • `.XezSuggestionPill <opsi1> | <opsi2> | <opsi3>` — Opsi kustom',
                '╰──────────────────────────────'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '💊', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText });
        }

        try {
            await sock.sendMessage(from, { react: { text: '💡', key: msg.key } }).catch(() => {});

            const rich = new XezRich(sock);
            rich.addXezText('*Apakah ada hal lain yang ingin Anda ketahui?*');

            if (sub === 'all') {
                rich.addXezSuggest([
                    'Jelaskan lebih mendalam',
                    'Berikan contoh kode praktis',
                    'Ringkas dalam 3 poin utama',
                    'Bagaimana cara implementasinya?'
                ]);
            } else if (sub === 'tech') {
                rich.addXezSuggest([
                    'Cek status PM2 VPS',
                    'Tampilkan log error terakhir',
                    'Restart botwaxez'
                ]);
            } else {
                const raw = args.join(' ');
                const pills = raw.includes('|') ? raw.split('|').map(s => s.trim()).filter(Boolean) : [raw];
                rich.addXezSuggest(pills);
            }

            await rich.send(from);
        } catch (err) {
            console.error('[XezSuggestionPill] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal merender XezSuggestionPill: ${err.message}` }).catch(() => {});
        }
    }
};
