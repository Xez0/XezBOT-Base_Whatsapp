/**
 * .st <teks> — Set Title AIRich
 * Owner Only
 */
module.exports = {
    name: 'st',
    ownerOnly: true,
    description: 'Set Title AIRich — Owner Only',
    async execute({ sock, from, args, msg }) {
        const { AIRich } = require('../../lib/MessageBuilder');
        const titleText = args.join(' ').trim() || '🚀 XezBOT';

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
            .setTitle(titleText)
            .addText('\u200B')
            .send(from, { includesUnifiedResponse: false, quoted: quotedContext });
    }
};

