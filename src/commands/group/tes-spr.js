'use strict';

const { sendGroupPersonalizedTag } = require('../../lib/sPR_Full');
const saCmd = require('./sa');
const cmCmd = require('./cm');
const cm2Cmd = require('./cm2');

const MODES = {
    '-sa': saCmd,
    '-announce': saCmd,
    '-cm': cmCmd,
    '-hide': cmCmd,
    '-cm2': cm2Cmd,
    '-only': cm2Cmd,
};

module.exports = {
    name: 'tes-spr',
    aliases: ['tesspr', 'sprtag'],
    description: 'All-in-one sPR (tag personalisasi, -sa announce, -cm hide target, -cm2 only target)',
    async execute(ctx) {
        const { sock, from, msg, isGroup, args = [], usedPrefix = '.' } = ctx;
        const first = (args[0] || '').toLowerCase();

        if (first === '-h' || first === '--help' || first === 'help') {
            return sock.sendMessage(from, {
                text: [
                    '*[ sPR ALL-IN-ONE ]*',
                    `• \`${usedPrefix}tes-spr [teks]\` — Tag personalisasi semua member`,
                    `• \`${usedPrefix}tes-spr -sa <teks>\` — Kirim ke grup announce-only`,
                    `• \`${usedPrefix}tes-spr -cm <teks>\` — Sembunyikan pesan dari target (reply/tag/-t)`,
                    `• \`${usedPrefix}tes-spr -cm2 <teks>\` — Pesan khusus target saja (yang lain invisible)`,
                ].join('\n'),
            }, { quoted: msg });
        }

        const handler = MODES[first];
        if (handler) {
            return handler.execute({ ...ctx, args: args.slice(1) });
        }

        if (!isGroup) {
            return sock.sendMessage(from, { text: '❌ Perintah ini hanya bisa digunakan di dalam grup!' }, { quoted: msg });
        }

        try {
            const customTextXez = args.join(' ').trim();
            await sock.sendMessage(from, { text: '⏳ _Menjalankan sPR_Full.sendGroupPersonalizedTag..._' }, { quoted: msg });
            await sendGroupPersonalizedTag(sock, from, customTextXez);
        } catch (errXez) {
            console.error('[TES-SPR ERROR]', errXez);
            await sock.sendMessage(from, { text: `❌ Gagal memproses tes-spr: ${errXez.message}` });
        }
    }
};
