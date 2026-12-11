'use strict';

const { createRich } = require('../../lib/richTemplate');

module.exports = {
    name: 'richdemo',
    aliases: ['rich'],
    description: 'Demo pesan Rich UI menggunakan satu file richTemplate.js',
    async execute({ sock, msg, from, config }) {
        await createRich(sock, { footer: `${config.botName} • richTemplate.js` })
            .addText(`## ${config.botName} • Rich UI Template\nContoh pemakaian \`src/lib/richTemplate.js\` (heading, markdown, divider, table, dan code).`)
            .addDivider()
            .addTable({
                headers: ['Fitur', 'Status'],
                rows: [
                    ['Auto-Loader', 'Aktif'],
                    ['richTemplate.js', 'Aktif'],
                    ['ButtonV2', 'Aktif'],
                ],
            })
            .addCode('javascript', `const rich = require('./src/lib/richTemplate');\nawait rich.sendRichText(sock, from, '# Halo Dunia');`)
            .send(from, { quoted: msg });
    }
};
