module.exports = {
    name: 'tagall',
    description: 'Tag semua member group',
    async execute({ sock, from, msg, isGroup, pushName }) {
        if (!isGroup) {
            await sock.sendMessage(from, { text: '> ❌ *G A G A L*\n> \u200B\u200B_Command ini hanya bisa digunakan di group!_' });
            return;
        }

        try {
            const groupMetadata = await sock.groupMetadata(from);
            const participants = groupMetadata.participants;

            let tagText = `> ​​📢 *T A G   A L L   M E M B E R S*\n> \u200B\u200B_Oleh:_ *${pushName}*\n> \u200B\u200Bㅤ\n`;

            const mentions = [];

            for (const participant of participants) {
                const number = participant.id.split('@')[0];
                tagText += `> ​​@${number}\n`;
                mentions.push(participant.id);
            }

            tagText += `> ​​ㅤ\n> \u200B\u200BTotal: *${participants.length}* members`;

            await sock.sendMessage(from, {
                text: tagText,
                mentions,
            }, { quoted: msg });
        } catch (err) {
            console.error('Error tagall:', err);
            await sock.sendMessage(from, { text: '❌ Gagal tag all. Bot harus jadi admin group.' });
        }
    }
};

