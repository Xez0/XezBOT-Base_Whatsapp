module.exports = {
    name: 'hidetag',
    description: 'Tag seluruh member grup secara tersembunyi',
    async execute({ sock, from, args, msg, isGroup }) {
        if (!isGroup) {
            await sock.sendMessage(from, { text: '> ❌ *G A G A L*\n> \u200B\u200B_Command ini hanya bisa digunakan di dalam grup!_' });
            return;
        }

        try {
            const groupMetadata = await sock.groupMetadata(from);
            const participants = groupMetadata.participants;
            
            const senderId = msg.key.participant || msg.key.remoteJid;
            const senderData = participants.find(p => p.id === senderId);
            const isAdmin = senderData?.admin === 'admin' || senderData?.admin === 'superadmin';
            
            if (!isAdmin) {
                await sock.sendMessage(from, { text: '> ❌ *G A G A L*\n> \u200B\u200B_Maaf, command ini hanya untuk Admin Grup!_' });
                return;
            }

            // Kirim persis sesuai input user, tanpa tambahan teks apapun
            const messageText = args.join(' ');
            const mentions = participants.map(p => p.id);
            
            await sock.sendMessage(from, {
                text: messageText || '\u200B', // Zero-width space jika kosong agar tetap terkirim
                mentions: mentions
            });
            
        } catch (err) {
            console.error('Hidetag error:', err);
            await sock.sendMessage(from, { text: '❌ Terjadi kesalahan saat memproses hidetag.' });
        }
    }
};

