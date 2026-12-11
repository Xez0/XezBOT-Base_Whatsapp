'use strict';

const { AIRich } = require('../../lib/MessageBuilder');

module.exports = {
    name: 'richdemo',
    aliases: ['rich'],
    description: 'Demo pesan Rich UI menggunakan AIRich (Native GenAI)',
    async execute({ sock, msg, from, config }) {
        await new AIRich(sock)
            .addText(`## ${config.botName} • AIRich UI\nContoh komponen native WhatsApp (heading, markdown, divider, table, dan code).`)
            .addDivider()
            .addTable({
                headers: ['Fitur', 'Status'],
                rows: [
                    ['Auto-Loader', 'Aktif'],
                    ['AIRich UI', 'Aktif'],
                    ['ButtonV2', 'Aktif'],
                ],
            })
            .addCode('javascript', `console.log('${config.botName} ready!');`)
            .send(from, { quoted: msg });
    }
};
