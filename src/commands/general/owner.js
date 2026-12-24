'use strict';

const { sendButtons } = require('../../lib/interactive');

module.exports = {
    name: 'owner',
    description: 'Info owner bot',
    async execute({ sock, from, config, msg, args = [], usedPrefix = '.' }) {
        const sub = (args[0] || '').toLowerCase();
        if (['-h', '--help', 'help', '-?'].includes(sub)) {
            return sock.sendMessage(from, {
                text: `*[ OWNER BOT ]*\nMenampilkan informasi kontak owner bot.\n\n• \`${usedPrefix}owner\` — Kirim kartu kontak & tombol chat owner`
            }, { quoted: msg });
        }

        const configured = config.ownerNumbers?.[0];
        const ownerNumber = (configured && !/^628x+$/i.test(configured)) ? configured : '6285748527258';
        const ownerName = (config.ownerName && config.ownerName !== 'Owner') ? config.ownerName : 'Xez';
        const contactName = `Owner ${ownerName}`;

        const ownerText = `*Bot Owner*

• *Nama:* ${ownerName}
• *Nomor:* \`${ownerNumber}\`
• *Bot:* ${config.botName}

_Silakan hubungi owner untuk request fitur atau bantuan!_`.trim();

        const fakeContactQuote = {
            key: {
                fromMe: false,
                participant: '0@s.whatsapp.net',
                remoteJid: '0@s.whatsapp.net',
                id: 'OWNER-' + Math.random().toString(36).substring(2).toUpperCase()
            },
            message: {
                contactMessage: {
                    displayName: contactName,
                    vcard: `BEGIN:VCARD\nVERSION:3.0\nN:;${contactName};;;\nFN:${contactName}\nORG:WhatsApp Business\nTEL;type=CELL;type=VOICE;waid=${ownerNumber}:+${ownerNumber}\nEND:VCARD`
                }
            }
        };

        await sendButtons(sock, from, {
            body: ownerText,
            footer: `${config.botName} • Contact Owner`,
            buttons: [
                {
                    type: 'url',
                    display_text: '💬 Chat Owner',
                    url: `https://wa.me/${ownerNumber}?text=${encodeURIComponent(`Halo Owner ${config.botName}, saya butuh bantuan terkait bot.`)}`
                }
            ],
            quoted: fakeContactQuote,
            contextInfo: {
                isForwarded: true,
                forwardingScore: 999,
                forwardedNewsletterMessageInfo: {
                    newsletterJid: '120363233827255152@newsletter',
                    serverMessageId: 1,
                    newsletterName: config.botName
                }
            }
        });
    }
};
