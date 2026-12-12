/**
 * .ql [text1 | text2 | text3] — Level AIRich
 * Owner Only
 */
module.exports = {
    name: 'ql',
    ownerOnly: true,
    description: 'Level AIRich with custom text — Owner Only',
    async execute({ sock, from, args, msg }) {
        const { AIRich } = require('../../lib/MessageBuilder');
        
        // Default values
        let lv1 = 'Level 1';
        let lv2 = 'Level 2';
        let lv3 = 'Level 3';
        
        const fullText = args.join(' ').trim();
        if (fullText) {
            const parts = fullText.split('|').map(p => p.trim());
            if (parts[0]) lv1 = parts[0];
            if (parts[1]) lv2 = parts[1];
            if (parts[2]) lv3 = parts[2];
        }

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
            .addText(`> ${lv1}\n>> ${lv2}\n>>> ${lv3}`)
            .send(from, { quoted: quotedContext });
    }
};

