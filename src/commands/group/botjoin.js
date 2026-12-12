module.exports = {
    name: 'botjoin',
    aliases: ['join'],
    ownerOnly: true,
    description: 'Join grup WhatsApp via link',
    async execute({ sock, from, args, msg, usedPrefix, sender, config, isOwner }) {
        // Hanya bisa digunakan oleh owner
        console.log(`[BOTJOIN] Sender: ${sender}, isOwner: ${isOwner}`);
        
        if (!isOwner) return;
        const text = args.join(' ');
        if (!text) {
            await sock.sendMessage(from, { text: '❌ Masukkan link grup WhatsApp.' }, { quoted: msg });
            return;
        }

        // Ekstrak kode invite dari link
        const linkRegex = /chat\.whatsapp\.com\/([a-zA-Z0-9_-]+)/i;
        const match = text.match(linkRegex);

        if (!match || !match[1]) {
            await sock.sendMessage(from, { text: '❌ Link grup tidak valid. Pastikan formatnya benar.' }, { quoted: msg });
            return;
        }

        if (match && match[1]) {
            const inviteCode = match[1];
            try {
                await sock.sendMessage(from, { react: { text: "⏳", key: msg.key } });
                const joinedJid = await sock.groupAcceptInvite(inviteCode);
                if (joinedJid) {
                    const { setGroupStatus } = require('../../lib/groupStatus');
                    setGroupStatus(joinedJid, 'active');
                    console.log(`[BOTJOIN] Group ${joinedJid} automatically approved via owner botjoin`);
                }
                await sock.sendMessage(from, { react: { text: "✅", key: msg.key } });
            } catch (error) {
                console.error('[BOTJOIN] Gagal join grup:', error);
                await sock.sendMessage(from, { react: { text: "❌", key: msg.key } });
                
                let errorMsg = error.message || String(error);
                let replyText = `❌ Gagal join grup.`;
                
                if (errorMsg.includes('not-authorized') || errorMsg.includes('401')) {
                    replyText += `\nBot mungkin dibanned dari grup tersebut.`;
                } else if (errorMsg.includes('forbidden') || errorMsg.includes('403')) {
                    replyText += `\nLink grup telah di-reset, atau grup memerlukan persetujuan admin untuk bergabung.`;
                } else if (errorMsg.includes('410') || errorMsg.includes('gone')) {
                    replyText += `\nLink tautan grup sudah kadaluarsa atau di-reset.`;
                } else if (errorMsg.includes('409') || errorMsg.includes('conflict')) {
                    replyText += `\nBot sudah berada di dalam grup tersebut.`;
                } else {
                    replyText += `\nAlasan: ${errorMsg}`;
                }
                
                await sock.sendMessage(from, { text: replyText }, { quoted: msg });
            }
        }
    }
};

