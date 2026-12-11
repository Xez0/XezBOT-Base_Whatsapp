'use strict';

const { XezRich } = require('../../lib/XezRich');

module.exports = {
    name: 'richdemo',
    aliases: ['rich'],
    description: 'Demo pesan Rich UI menggunakan XezRich builder',
    async execute({ sock, msg, from, config, usedPrefix }) {
        const rich = new XezRich(sock, { quoted: msg });
        rich.addXezHeading(2, `${config.botName} • XezRich UI`);
        rich.addXezText('Contoh komponen **XezRich** native WhatsApp (heading, markdown, code, table, divider, dan suggestion pill).');
        rich.addXezDivider();
        rich.addXezTable({
            headers: ['Fitur', 'Status'],
            rows: [
                ['Auto-Loader', 'Aktif'],
                ['XezRich UI', 'Aktif'],
                ['ButtonV2', 'Aktif'],
            ],
        });
        rich.addXezCode('javascript', `console.log('${config.botName} ready!');`);
        rich.addXezSuggest([
            { label: 'Lihat Menu', id: `${usedPrefix}menu` },
            { label: 'List Komponen', id: `${usedPrefix}listrich` },
        ]);
        await rich.send(from);
    }
};
