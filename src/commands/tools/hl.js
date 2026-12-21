/**
 * .hl <teks> — Hyperlink AIRich
 * Owner Only
 */
module.exports = {
    name: 'hl',
    ownerOnly: true,
    description: 'Hyperlink AIRich — Owner Only',
    async execute({ sock, from, args, msg }) {
        const { AIRich } = require('../../lib/MessageBuilder');
        // Format: .hl <teks> <url>  atau  .hl <teks> (default url google)
        const fullText = args.join(' ').trim();
        
        // Cek apakah ada URL di akhir
        const urlMatch = fullText.match(/^(.+?)\s+(https?:\/\/\S+)$/);
        let displayText, url;
        
        if (urlMatch) {
            displayText = urlMatch[1].trim();
            url = urlMatch[2];
        } else {
            displayText = fullText || 'Google Search';
            url = 'https://google.com';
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
            .addText(`[${displayText}](${url})`)
            .send(from, { quoted: quotedContext });
    }
};

