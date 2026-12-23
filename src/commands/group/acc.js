'use strict';

const { setGroupStatus } = require('../../lib/groupStatus');

module.exports = {
    name: 'acc',
    ownerOnly: true,
    description: 'Menyetujui/mengaktifkan bot di grup ini (Owner Only)',
    async execute({ sock, msg, from, isOwner, args = [], usedPrefix = '.' }) {
        if (!isOwner) return;

        const sub = (args[0] || '').toLowerCase();
        if (['-h', '--help', 'help', '-?'].includes(sub)) {
            await sock.sendMessage(from, {
                text: `*[ ACC GRUP ]*\nMenyetujui dan mengaktifkan bot di grup ini.\n\n• \`${usedPrefix}acc\` — Aktifkan bot di grup ini (Owner Only)`
            }, { quoted: msg });
            return;
        }

        if (!from.endsWith('@g.us')) {
            await sock.sendMessage(from, { text: 'Perintah ini hanya bisa digunakan di grup.' }, { quoted: msg });
            return;
        }

        setGroupStatus(from, 'active');

        await sock.sendMessage(from, {
            text: '🔊 *XezBOT Berhasil Diaktifkan!*\nBot sekarang aktif di grup ini. Gunakan `.gc` untuk mengatur hak akses member/grup.'
        }, { quoted: msg });
    }
};
