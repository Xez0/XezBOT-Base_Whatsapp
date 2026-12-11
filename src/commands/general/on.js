module.exports = {
    name: 'on',
    ownerOnly: true,
    description: 'Mengaktifkan kembali bot di grup ini (Owner Only)',
    async execute({ sock, msg, from, isOwner }) {
        if (!isOwner) return;
        if (!from.endsWith('@g.us')) {
            await sock.sendMessage(from, { text: 'Perintah ini hanya bisa digunakan di grup.' }, { quoted: msg });
            return;
        }

        if (!global.mutedGroups) global.mutedGroups = new Set();
        global.mutedGroups.delete(from);

        await sock.sendMessage(from, { text: '🔊 *Bot kembali aktif di grup ini.*\nBot siap melayani perintah kembali.' }, { quoted: msg });
    }
};

