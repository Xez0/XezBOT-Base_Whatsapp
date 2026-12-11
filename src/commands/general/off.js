module.exports = {
    name: 'off',
    ownerOnly: true,
    description: 'Menonaktifkan bot di grup ini (Owner Only)',
    async execute({ sock, msg, from, isOwner }) {
        if (!isOwner) return;
        if (!from.endsWith('@g.us')) {
            await sock.sendMessage(from, { text: 'Perintah ini hanya bisa digunakan di grup.' }, { quoted: msg });
            return;
        }

        if (!global.mutedGroups) global.mutedGroups = new Set();
        global.mutedGroups.add(from);

        await sock.sendMessage(from, { text: '🔇 *Bot telah dimatikan di grup ini.*\nBot tidak akan merespons pesan apapun lagi sampai diaktifkan kembali.' }, { quoted: msg });
    }
};

