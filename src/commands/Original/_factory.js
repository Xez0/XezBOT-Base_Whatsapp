'use strict';

const { AIRich } = require('../../lib/MessageBuilder');

/**
 * Shared factory for native WhatsApp APK GenAI/FOA typenames.
 */
module.exports = function createOriginalTypename(name, description) {
    return {
        name,
        aliases: [],
        category: 'Original',
        description: `Typename Induk: ${name} (${description})`,
        async execute({ sock, from, msg, args = [] }) {
            const sub = (args[0] || '').toLowerCase();
            if (!sub || sub === 'info' || sub === 'help' || sub === 'menu') {
                const info = [
                    `*${name}*`,
                    `Deskripsi: ${description}`,
                    `Gunakan \`.${name} demo\` untuk mengirim contoh payload native.`,
                ].join('\n');
                return sock.sendMessage(from, { text: info }, { quoted: msg });
            }

            const rich = new AIRich(sock, { dynamic: false });
            rich.setFooter(`${name} • Native APK Typename`);
            rich.addText(`*${name}*\n${description}`);
            rich.addCode('json', JSON.stringify({ __typename: name, status: 'active' }, null, 2));
            await rich.send(from, { quoted: msg });
        },
    };
};
