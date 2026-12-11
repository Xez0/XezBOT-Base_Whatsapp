'use strict';

const { sendButtons } = require('../../lib/interactive');

module.exports = {
    name: 'owner',
    description: 'Menampilkan kontak owner bot',
    async execute({ sock, from, config, msg }) {
        const ownerNumber = config.ownerNumbers[0] || '628xxxxxxxxxx';
        const ownerName = config.ownerName || 'Owner';

        const ownerText = [
            `*Bot Owner*`,
            `• *Nama:* ${ownerName}`,
            `• *Nomor:* \`${ownerNumber}\``,
            `• *Bot:* ${config.botName}`,
        ].join('\n');

        await sendButtons(sock, from, {
            body: ownerText,
            footer: `${config.botName} • Contact Owner`,
            buttons: [
                {
                    type: 'url',
                    display_text: '💬 Chat Owner',
                    url: `https://wa.me/${ownerNumber}`,
                },
            ],
            quoted: msg,
        });
    }
};
