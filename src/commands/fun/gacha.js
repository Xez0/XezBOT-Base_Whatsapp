'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { generateWAMessageFromContent, proto } = require('@whiskeysockets/baileys');

const GACHA_HTML_PATH = path.join(__dirname, '../public/gacha.html');

function getGachaHtml() {
    try {
        return fs.readFileSync(GACHA_HTML_PATH, 'utf8');
    } catch (e) {
        console.error('[GACHA] Failed to read gacha.html:', e);
        return '<html><body><h2>Genshin Wish Simulator</h2></body></html>';
    }
}

async function sendGenshinGacha(sock, jid) {
    const htmlPayload = getGachaHtml();

    const dataObj = {
        response_id: 'genshin-gacha-' + Date.now(),
        sections: [
            {
                view_model: {
                    primitive: {
                        __typename: 'GenAIaeacdsnwHtmlPrimitive',
                        payload: htmlPayload.trim(),
                        trusted_sources: [
                            'xezz.dev',
                            'cylic.dev',
                            'genshin.hoyoverse.com'
                        ]
                    },
                    __typename: 'GenAISingleLayoutViewModel'
                }
            }
        ]
    };

    const richContent = {
        messageType: 1,
        submessages: [
            {
                messageType: 2,
                messageText: 'GENSHIN IMPACT • WISH SIMULATOR'
            }
        ],
        unifiedResponse: {
            data: Buffer.from(JSON.stringify(dataObj)).toString('base64')
        },
        contextInfo: {
            mentionedJid: [],
            groupMentions: [],
            statusAttributions: [],
            forwardingScore: 1,
            isForwarded: true,
            forwardedAiBotMessageInfo: {
                botJid: '867051314767696@bot'
            },
            forwardOrigin: 4
        }
    };

    const initialPayload = {
        messageContextInfo: {
            deviceListMetadata: {},
            deviceListMetadataVersion: 2,
            messageSecret: 'IXeQgrWXayoIRuFpzUu6dBdxcrHQbac5h8EI2k0R6j0='
        },
        botForwardedMessage: {
            message: {
                richResponseMessage: richContent
            }
        }
    };

    const msg = generateWAMessageFromContent(jid, initialPayload, {
        additionalAttributes: {
            type: 'text'
        }
    });

    const sentId = await sock.relayMessage(jid, msg.message, { messageId: msg.key.id });
    return sentId || msg.key.id;
}

module.exports = {
    name: 'gacha',
    aliases: ['wish', 'genshingacha', 'genshinwish', 'pull', 'roll'],
    description: 'Genshin Impact Interactive Wish Simulator FOAHtml in WhatsApp',

    async execute({ sock, from, msg, chat, args = [] }) {
        const targetJid = from || chat || msg?.key?.remoteJid;
        try {
            if (msg?.key && sock && typeof sock.sendMessage === 'function') {
                await sock.sendMessage(targetJid, { react: { text: '✨', key: msg.key } }).catch(() => {});
            }
            await sendGenshinGacha(sock, targetJid);
            console.log(`[GACHA] Berhasil mengirim Genshin Gacha Simulator ke ${targetJid}`);
        } catch (err) {
            console.error('[GACHA ERROR]', err);
            if (msg?.reply) {
                await msg.reply(`❌ Gagal merender Gacha Simulator: ${err.message}`);
            } else if (sock && typeof sock.sendMessage === 'function') {
                await sock.sendMessage(targetJid, { text: `❌ Gagal: ${err.message}` }).catch(() => {});
            }
        }
    },

    async run({ sock, m, chat, from }) {
        const targetJid = from || chat || m?.key?.remoteJid;
        return await sendGenshinGacha(sock, targetJid);
    },

    sendGenshinGacha
};

