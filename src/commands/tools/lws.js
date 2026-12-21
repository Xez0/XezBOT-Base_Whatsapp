/**
 * .lws (Label Web Search)
 * 
 * Interactive Native Flow message dengan label web search / forward saluran dan penawaran terbatas.
 */

const crypto = require('crypto');
const { prepareWAMessageMedia, generateWAMessageFromContent } = require('@whiskeysockets/baileys');

module.exports = {
    name: 'lws',
    aliases: ['label-web-search', 'lable-web-search'],
    ownerOnly: true,
    description: 'Kirim pesan interaktif dengan label Cari di Web (Owner only)',
    async execute({ sock, from, msg }) {
        try {
            const botJid = sock.user.id;
            const imageUrl = 'https://i.ibb.co.com/LznHDrkh/Columbina.jpg';

            const media = await prepareWAMessageMedia(
                { image: { url: imageUrl } },
                { upload: sock.waUploadToServer }
            );

            const msgObj = generateWAMessageFromContent(
                from,
                {
                    viewOnceMessage: {
                        message: {
                            messageContextInfo: {
                                deviceListMetadata: {},
                                deviceListMetadataVersion: 2,
                                messageSecret: crypto.randomBytes(32)
                            },
                            interactiveMessage: {
                                contextInfo: {
                                    isForwarded: true,
                                    forwardingScore: 999,
                                    forwardedNewsletterMessageInfo: {
                                        newsletterJid: '120363408028107138@newsletter',
                                        serverMessageId: 1,
                                        newsletterName: 'Xez'
                                    }
                                },
                                header: {
                                    title: '',
                                    hasMediaAttachment: true,
                                    ...media
                                },
                                body: { text: '' },
                                footer: { text: '' },
                                nativeFlowMessage: {
                                    buttons: [
                                        {
                                            name: 'order_status',
                                            buttonParamsJson: JSON.stringify({
                                                order: {
                                                    subtotal: {
                                                        value: null,
                                                        offset: 100
                                                    },
                                                    tax: {
                                                        value: null,
                                                        offset: 100
                                                    },
                                                    currency: 'IDR'
                                                }
                                            })
                                        }
                                    ],
                                    messageParamsJson: JSON.stringify({
                                        limited_time_offer: {
                                            text: 'XezBOT',
                                            url: 'https://xezz.dev',
                                            copy_code: 'XezBOT',
                                            expiration_time: Date.now() + 86400000
                                        }
                                    })
                                }
                            }
                        }
                    }
                },
                { userJid: botJid }
            );

            await sock.relayMessage(
                from,
                msgObj.message,
                {
                    messageId: msgObj.key.id,
                    additionalNodes: [
                        {
                            tag: 'biz',
                            attrs: {
                                actual_actors: '2',
                                host_storage: '2',
                                privacy_mode_ts: '1685543035'
                            },
                            content: [
                                {
                                    tag: 'interactive',
                                    attrs: {
                                        type: 'native_flow',
                                        v: '1'
                                    },
                                    content: [
                                        {
                                            tag: 'native_flow',
                                            attrs: {
                                                v: '9',
                                                name: 'mixed'
                                            }
                                        }
                                    ]
                                }
                            ]
                        }
                    ]
                }
            );
        } catch (err) {
            console.error('[LWS] Error executing command:', err);
            await sock.sendMessage(from, { text: '❌ Error lws: ' + (err?.message || err) }, { quoted: msg });
        }
    }
};

