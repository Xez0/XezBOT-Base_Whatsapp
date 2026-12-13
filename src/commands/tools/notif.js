const { generateWAMessageFromContent } = require('@whiskeysockets/baileys');

module.exports = {
    name: 'notif',
    description: 'Balas pesan dengan statusQuestionAnswerMessage',
    ownerOnly: true,
    async execute({ sock, from, msg, args, isOwner }) {
        if (!isOwner) return;
        let amount = 1;
        let textArgs = args;
        
        if (args.length > 0 && !isNaN(args[0])) {
            amount = parseInt(args[0]);
            if (amount > 100) amount = 100; // Limit max spam to 100 to prevent crash/ban
            textArgs = args.slice(1);
        }
        
        const text = textArgs.length > 0 ? textArgs.join(' ') : "XezBOT";

        let targetKey = msg.key;
        let targetMsg = msg;
        
        const contextInfo = msg.message?.extendedTextMessage?.contextInfo;
        if (contextInfo && contextInfo.stanzaId) {
            targetKey = {
                remoteJid: from,
                id: contextInfo.stanzaId,
                participant: contextInfo.participant || from,
                fromMe: contextInfo.participant === sock.user?.id
            };
        }

        const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

        for (let i = 0; i < amount; i++) {
            const responseMsg = await generateWAMessageFromContent(from, 
                {
                    statusQuestionAnswerMessage: {
                        key: targetKey,
                        text: text
                    }
                }, 
                {
                    userJid: sock.user?.id,
                    quoted: targetMsg
                }
            );

            await sock.relayMessage(responseMsg.key.remoteJid, responseMsg.message, { messageId: responseMsg.key.id });
            
            if (amount > 1 && i < amount - 1) {
                await delay(800); // Jeda 800ms agar tidak terkena limit rate
            }
        }
    }
};

