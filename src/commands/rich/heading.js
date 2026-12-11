/**
 * .# <teks>     → Heading H1
 * .#2 <teks>    → Heading H2
 * ...
 * .#6 <teks>    → Heading H6
 * 
 * Owner Only
 */
module.exports = {
    name: '#',
    ownerOnly: true,
    description: 'Heading AIRich (H1-H6) — Owner Only',
    async execute({ sock, from, args, msg }) {
        const { AIRich } = require('../../lib/MessageBuilder');
        const text = args.join(' ').trim() || 'Xez';

        const quotedMsg = msg?.message?.extendedTextMessage?.contextInfo?.quotedMessage;
        let quotedContext = undefined;
        if (quotedMsg) {
            const ctxInfo = msg?.message?.extendedTextMessage?.contextInfo;
            if (ctxInfo && ctxInfo.stanzaId) {
                quotedContext = {
                    key: {
                        remoteJid: from,
                        fromMe: ctxInfo.participant === sock.user?.id,
                        id: ctxInfo.stanzaId,
                        participant: ctxInfo.participant
                    },
                    message: ctxInfo.quotedMessage
                };
            }
        }

        await new AIRich(sock)
            .addText(`# ${text}`)
            .send(from, { quoted: quotedContext });
    }
};

