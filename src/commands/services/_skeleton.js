'use strict';

const tesSpr = require('../group/tes-spr');

module.exports = function createServiceCommand(name, aliases, label, description) {
    return {
        name,
        aliases,
        category: 'services',
        description,
        async execute(ctx) {
            const { sock, msg, from, sender, isGroup, args = [], usedPrefix = '.' } = ctx;
            const text = args.join(' ').trim() || `[${label}] Pesan khusus untukmu.`;

            if (isGroup) {
                const target = (sender || '').split('@')[0].split(':')[0];
                const mode = args[0] === '-all' ? [] : ['-only', `-t`, target];
                const body = args[0] === '-all' ? (args.slice(1).join(' ').trim() || text) : text;
                return tesSpr.execute({ ...ctx, args: [...mode, body] });
            }

            return sock.sendMessage(from, { text: `*${label}*\n${text}\n\n_${usedPrefix}${name} -all <teks> di grup untuk tag personalisasi semua member._` }, { quoted: msg });
        },
    };
};
