'use strict';

module.exports = {
    name: 'self',
    aliases: ['public'],
    ownerOnly: true,
    description: 'Mengatur mode Self (hanya Owner) atau Public (Owner Only)',
    async execute({ sock, msg, from, args, isOwner, text, usedPrefix }) {
        if (!isOwner) return;

        const invoked = (text || '').slice((usedPrefix || '').length).trim().split(/\s+/)[0]?.toLowerCase();
        const sub = (args[0] || '').toLowerCase();
        const p = usedPrefix || '.';

        if (['-h', '--help', 'help', '-?'].includes(sub)) {
            const statusText = global.selfMode ? '🔒 *SELF MODE*' : '🌐 *PUBLIC MODE*';
            await sock.sendMessage(from, {
                text: `*[ SELF / PUBLIC MODE ]*\nStatus saat ini: ${statusText}\n\n• \`${p}self\` — Toggle Self / Public\n• \`${p}self on\` — Hanya merespons Owner\n• \`${p}self off\` / \`${p}public\` — Respons semua pengguna\n• \`${p}self status\` — Cek status mode`
            }, { quoted: msg });
            return;
        }

        if (sub === 'status') {
            const statusText = global.selfMode ? '🔒 *SELF MODE* (hanya Owner)' : '🌐 *PUBLIC MODE* (semua pengguna)';
            await sock.sendMessage(from, { text: `Status bot saat ini: ${statusText}` }, { quoted: msg });
            return;
        }

        if (invoked === 'public' || sub === 'off' || sub === 'public') {
            global.selfMode = false;
            await sock.sendMessage(from, { text: '🌐 *Mode Public aktif.*\nBot kembali merespons perintah dari semua pengguna.' }, { quoted: msg });
            return;
        }

        if (sub === 'on' || sub === 'self') {
            global.selfMode = true;
            await sock.sendMessage(from, { text: '🔒 *Mode Self aktif.*\nBot sekarang hanya merespons perintah dari Owner.' }, { quoted: msg });
            return;
        }

        global.selfMode = !global.selfMode;
        const msgText = global.selfMode
            ? '🔒 *Mode Self aktif.*\nBot sekarang hanya merespons perintah dari Owner.'
            : '🌐 *Mode Public aktif.*\nBot kembali merespons perintah dari semua pengguna.';
        await sock.sendMessage(from, { text: msgText }, { quoted: msg });
    }
};
