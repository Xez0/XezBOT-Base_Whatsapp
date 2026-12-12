'use strict';

const crypto = require('crypto');
const { generateMessageIDV2, proto } = require('@whiskeysockets/baileys');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const MESSAGE_EDIT_TYPE = proto.Message.ProtocolMessage.Type.MESSAGE_EDIT || 14;

// Sertifikat & Signature Resmi Meta AI 2025/2026 (Verified Leaf au6)
const META_SECRET = 'DsOVjBvTEvFxE2IIzXAuIM2u0NJd7SqQZkFvWXAt8YQ=';
const META_SIG = 'FMs/rwLtFApQw0RoBuyDCID8GORlWd0Y+XBK2o1rB0mKyTDRsPChkpFB/ajTYB28hPOGigCCuITJNA0KmnXfAw==';
const META_C1 = 'MIICpzCCAk6gAwIBAgIUXiXBkuEC+IqpWj1mjO+lTczrgIQwCgYIKoZIzj0EAwIweTEiMCAGA1UEAwwZTWV0YSBXQSBTUyBJbnQgQ0EgMjAyNS0wOTELMAkGA1UEBhMCVVMxEzARBgNVBAgMCkNhbGlmb3JuaWExEzARBgNVBAcMCk1lbmxvIFBhcmsxHDAaBgNVBAoME01ldGEgUGxhdGZvcm1zIEluYy4wHhcNMjYwODE1MTgzMTQ0WhcNMjcwMzAzMTgzMTU0WjAeMRwwGgYDVQQDDBNzdmM6d2EtYm90LW1zZy1sZWFmMCowBQYDK2VwAyEAUhf1aXWeYAta5f0TsRIWH53XgcvbGYZtg81I+TEqspmjggE8MIIBODALBgNVHQ8EBAMCB4AwHQYDVR0OBBYEFEKKGZm1zCinzSwAt/anvLzP4WX3MIG0BgNVHSMEgawwgamAFO81YRGUWbuc0xuufO+lFiYAOjGOoXukeTB3MSAwHgYDVQQDDBdNZXRhIFdBIEZlYXR1cmUgUm9vdCBDQTELMAkGA1UEBhMCVVMxEzARBgNVBAgMCkNhbGlmb3JuaWExEzARBgNVBAcMCk1lbmxvIFBhcmsxHDAaBgNVBAoME01ldGEgUGxhdGZvcm1zIEluYy6CFEZvL5Zv8AJ8duOmVC+Foy7F4yg7MFMGCysGAQQBgsAVAgIQBEQMQlVSSTptcmw6Ly9jZXJ0aWZpY2F0ZV9zZXJ2aWNlLndoYXRzYXBwX3NpbXBsZV9zaWduYWwvU2VyaWFsTnVtYmVyczAKBggqhkjOPQQDAgNHADBEAiAfNFMjzPqxjKgjkEkFl+A/vE+nVR/wW+wKcJbVhJu9dwIgHVDG5xL3YBA/6jMeXQUUt2tJih9SAYg4RgWp5oHm7LA=';
const META_C2 = 'MIIDeDCCAx2gAwIBAgIURm8vlm/wAnx246ZUL4WjLsXjKDswCgYIKoZIzj0EAwIwdzEgMB4GA1UEAwwXTWV0YSBXQSBGZWF0dXJlIFJvb3QgQ0ExCzAJBgNVBAYTAlVTMRMwEQYDVQQIDApDYWxpZm9ybmlhMRMwEQYDVQQHDApNZW5sbyBQYXJrMRwwGgYDVQQKDBNNZXRhIFBsYXRmb3JtcyBJbmMuMB4XDTI1MDkwNDE4MDU0OVoXDTI3MDkwNDE4MDU0OVoweTEiMCAGA1UEAwwZTWV0YSBXQSBTUyBJbnQgQ0EgMjAyNS0wOTELMAkGA1UEBhMCVVMxEzARBgNVBAgMCkNhbGlmb3JuaWExEzARBgNVBAcMCk1lbmxvIFBhcmsxHDAaBgNVBAoME01ldGEgUGxhdGZvcm1zIEluYy4wWTATBgcqhkjOPQIBBggqhkjOPQMBBwNCAATs+c+UVhvMBZzu4AHndKKTZASPLp2vUt1g84aUpdOFqmqCs5KEJ8Sxhi8F9GX4P7rPLjfOwfFJRA6yrp+2cX0zo4IBgzCCAX8wHQYDVR0OBBYEFO81YRGUWbuc0xuufO+lFiYAOjGOMIG0BgNVHSMEgawwgamAFNO7KMTVSYUxkL6VS3LyWJw7m76zoXukeTB3MSAwHgYDVQQDDBdNZXRhIFdBIEZlYXR1cmUgUm9vdCBDQTELMAkGA1UEBhMCVVMxEzARBgNVBAgMCkNhbGlmb3JuaWExEzARBgNVBAcMCk1lbmxvIFBhcmsxHDAaBgNVBAoME01ldGEgUGxhdGZvcm1zIEluYy6CFALbuULsZlYXxk/Cz5I35uNJkpdAMA4GA1UdDwEB/wQEAwIBhjASBgNVHRMBAf8ECDAGAQH/AgEAMEUGA1UdHwQ+MDwwOqA4oDaGNGh0dHBzOi8vbWV0YS5wdWJsaWNrZXlpbmZyYS5jb20vYXJsL3doYXRzYXBwX2ZlYXR1cmUwIAYIKwYBBQUHAQEEFDASMBAGCCsGAQUFBzABhgROb25lMBoGCWCGSAGG+EIBDQQNFgtPbmNhbGw6IHBraTAKBggqhkjOPQQDAgNJADBGAiEAq7Ycf2W/cSA2Ni3L0sgYmPmlRxkPcMgOm+ZRgkiQsdwCIQD2XRUvySFSRYJSfyQW2m4ka8N9gJ8KRMD1KTwyXghXHQ==';

function buildCertCtx() {
    return {
        messageSecret: Buffer.from(META_SECRET, 'base64'),
        botMetadata: {
            verificationMetadata: {
                proofs: [{
                    version: 1,
                    useCase: 1,
                    signature: Buffer.from(META_SIG, 'base64'),
                    certificateChain: [
                        Buffer.from(META_C1, 'base64'),
                        Buffer.from(META_C2, 'base64')
                    ]
                }]
            }
        }
    };
}

module.exports = {
    name: 'owner2',
    aliases: ['owner-card', 'xezcard', 'xezprofile', 'profile2'],
    description: 'Meta GenAI Interactive Profile Card Owner Xez dengan Auto-Unduh / Auto-Edit (tanpa tombol Unduh manual)',
    ownerOnly: false,

    async execute({ sock, from, msg, args = [] }) {
        // Cek flag auto-edit / unduh
        const isManualUnduh = Array.isArray(args) && args.some(a => typeof a === 'string' && /^-{1,2}(unduh|manual|noedit)$/i.test(a.trim()));
        const autoEdit = !isManualUnduh;

        // Parameter profil kartu Xez
        const title = 'Xez';
        const subtitle = 'Owner of XezBot';
        const secondarySubtitle = 'Software Engineer';
        const entityUrl = 'https://xezz.dev';
        const avatarUrl = 'https://i.ibb.co.com/LznHDrkh/Columbina.jpg';

        const cardPayload = {
            response_id: crypto.randomUUID(),
            sections: [
                {
                    view_model: {
                        primitive: {
                            __typename: 'GenAICompactEntityPrimitive',
                            title: title,
                            subtitle: subtitle,
                            secondary_subtitle: secondarySubtitle,
                            entity_id: 867051314767696,
                            entity_url: entityUrl,
                            entity_type: 'PAGE',
                            action_type: 'FOLLOW',
                            is_verified: true,
                            image: {
                                url: avatarUrl,
                                url_fallback: avatarUrl
                            }
                        },
                        __typename: 'GenAISingleLayoutViewModel'
                    }
                }
            ]
        };

        const rich = {
            messageType: 1, // AI_RICH_RESPONSE_TYPE_STANDARD
            submessages: [
                {
                    messageType: 2, // AI_RICH_RESPONSE_TEXT
                    messageText: `${title} • ${subtitle}`
                }
            ],
            unifiedResponse: {
                data: Buffer.from(JSON.stringify(cardPayload), 'utf-8')
            },
            contextInfo: {
                forwardingScore: 1,
                isForwarded: true,
                forwardedAiBotMessageInfo: {
                    botJid: '867051314767696@bot',
                    botName: title,
                    creatorName: subtitle
                },
                forwardOrigin: 4 // META_AI
            }
        };

        const initialPayload = {
            messageContextInfo: {
                deviceListMetadata: {},
                deviceListMetadataVersion: 2,
                ...buildCertCtx()
            },
            botForwardedMessage: {
                message: {
                    richResponseMessage: rich
                }
            }
        };

        if (from.endsWith('@g.us')) {
            initialPayload.senderKeyDistributionMessage = {
                groupId: from,
                axolotlSenderKeyDistributionMessage: Buffer.from("MwjbpaaLAxADGiD+NraYpdv3yA7xb2aF1pjMegEL3mL4ZGlzoExnlxGF/CIhBbRuybrdz5yjZTsV8UkSwwsE703Ui7HyBpTEEmlEOMQk", 'base64')
            };
        }

        // Pre-generate ID untuk eksekusi pipeline Zero-Delay Auto-Unduh
        const msgId = generateMessageIDV2(sock?.user?.id || 'bot');
        const key = { remoteJid: from, fromMe: true, id: msgId };

        // Step 1: Kirim initial message (tanpa quoted & tanpa reaksi emoji)
        await sock.relayMessage(from, initialPayload, {
            messageId: msgId
        });

        // Step 2: Mekanisme Auto-Edit / Auto-Unduh (Zero-Delay + Micro-Burst Pipeline)
        // Menghilangkan tombol "Unduh / Tap to Download" dan langsung merender kartu di WhatsApp client.
        if (autoEdit !== false) {
            // Edit 1: Simultan 0ms (wrapped rich edit)
            await sock.relayMessage(from, {
                botForwardedMessage: {
                    message: {
                        protocolMessage: {
                            key,
                            type: MESSAGE_EDIT_TYPE,
                            timestampMs: Date.now(),
                            editedMessage: { richResponseMessage: rich }
                        }
                    }
                }
            }, {}).catch(() => {});

            // Micro-poke 1: @150ms (full payload agar client verifikasi proof & render auto)
            await sleep(150);
            await sock.relayMessage(from, {
                protocolMessage: {
                    key,
                    type: MESSAGE_EDIT_TYPE,
                    timestampMs: Date.now(),
                    editedMessage: initialPayload
                }
            }, {}).catch(() => {});

            // Micro-poke 2: @450ms (burst konfirmasi render state: READY)
            await sleep(300);
            await sock.relayMessage(from, {
                protocolMessage: {
                    key,
                    type: MESSAGE_EDIT_TYPE,
                    timestampMs: Date.now(),
                    editedMessage: initialPayload
                }
            }, {}).catch(() => {});
        }

        return msgId;
    }
};

