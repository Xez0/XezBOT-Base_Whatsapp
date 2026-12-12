/**
 * .color <teks> — Highlight Kuning AIRich
 * Owner Only
 */
module.exports = {
    name: 'color',
    ownerOnly: true,
    description: 'Highlight Kuning AIRich — Owner Only',
    async execute({ sock, from, args }) {
        const { AIRich } = require('../../lib/MessageBuilder');
        const text = args.join(' ').trim() || 'XezBOT';
        await new AIRich(sock)
            .addText(`=={ ${text} }==`)
            .send(from);
    }
};

