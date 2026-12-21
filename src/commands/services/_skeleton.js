'use strict';

/**
 * Shared skeleton template for account/service commands (no provider logic or data included).
 */
module.exports = function createServiceSkeleton(name, aliases, label, description) {
    return {
        name,
        aliases,
        category: 'services',
        description,
        async execute({ sock, msg, from, usedPrefix = '.', args = [] }) {
            const sub = (args[0] || '').toLowerCase();
            const text = [
                `*${label} (Template Skeleton)*`,
                `Command \`${usedPrefix}${name}\` siap dikustomisasi.`,
                '',
                '*Sub-command contoh:*',
                `• \`${usedPrefix}${name} cek\` — Contoh validasi/cek`,
                `• \`${usedPrefix}${name} info\` — Info layanan`,
                '',
                `Argumen diterima: \`${sub || '-'}\``,
                '_Tambahkan logika/API/database milikmu di file command ini._',
            ].join('\n');

            return sock.sendMessage(from, { text }, { quoted: msg });
        },
    };
};
