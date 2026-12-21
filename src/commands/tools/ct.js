/**
 * .ct <url> — Citation / Kutipan AIRich
 * Owner Only
 */
module.exports = {
    name: 'ct',
    ownerOnly: true,
    description: 'Citation AIRich — Owner Only',
    async execute({ sock, from, args, msg }) {
        const { AIRich } = require('../../lib/MessageBuilder');
        const url = args.join(' ').trim() || 'https://xezz.dev';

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
            .addText(`[](${url})`)
            .send(from, { quoted: quotedContext });
    }
};

