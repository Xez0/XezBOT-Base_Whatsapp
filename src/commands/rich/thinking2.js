'use strict';

const crypto = require('crypto');
const { generateMessageIDV2, generateWAMessageFromContent, jidNormalizedUser } = require('@whiskeysockets/baileys');

// Official Meta AI Proof & Certificates for Thinking
const THINKING_VERIFICATION_METADATA = {
    proofs: [
        {
            version: 1,
            useCase: 1,
            signature: 'FMs/rwLtFApQw0RoBuyDCID8GORlWd0Y+XBK2o1rB0mKyTDRsPChkpFB/ajTYB28hPOGigCCuITJNA0KmnXfAw==',
            certificateChain: [
                'MIICpzCCAk6gAwIBAgIUXiXBkuEC+IqpWj1mjO+lTczrgIQwCgYIKoZIzj0EAwIweTEiMCAGA1UEAwwZTWV0YSBXQSBTUyBJbnQgQ0EgMjAyNS0wOTELMAkGA1UEBhMCVVMxEzARBgNVBAgMCkNhbGlmb3JuaWExEzARBgNVBAcMCk1lbmxvIFBhcmsxHDAaBgNVBAoME01ldGEgUGxhdGZvcm1zIEluYy4wHhcNMjYwODE1MTgzMTQ0WhcNMjcwMzAzMTgzMTU0WjAeMRwwGgYDVQQDDBNzdmM6d2EtYm90LW1zZy1sZWFmMCowBQYDK2VwAyEAUhf1aXWeYAta5f0TsRIWH53XgcvbGYZtg81I+TEqspmjggE8MIIBODALBgNVHQ8EBAMCB4AwHQYDVR0OBBYEFEKKGZm1zCinzSwAt/anvLzP4WX3MIG0BgNVHSMEgawwgamAFO81YRGUWbuc0xuufO+lFiYAOjGOoXukeTB3MSAwHgYDVQQDDBdNZXRhIFdBIEZlYXR1cmUgUm9vdCBDQTELMAkGA1UEBhMCVVMxEzARBgNVBAgMCkNhbGlmb3JuaWExEzARBgNVBAcMCk1lbmxvIFBhcmsxHDAaBgNVBAoME01ldGEgUGxhdGZvcm1zIEluYy6CFEZvL5Zv8AJ8duOmVC+Foy7F4yg7MFMGCysGAQQBgsAVAgIQBEQMQlVSSTptcmw6Ly9jZXJ0aWZpY2F0ZV9zZXJ2aWNlLndoYXRzYXBwX3NpbXBsZV9zaWduYWwvU2VyaWFsTnVtYmVyczAKBggqhkjOPQQDAgNHADBEAiAfNFMjzPqxjKgjkEkFl+A/vE+nVR/wW+wKcJbVhJu9dwIgHVDG5xL3YBA/6jMeXQUUt2tJih9SAYg4RgWp5oHm7LA=',
                'MIIDeDCCAx2gAwIBAgIURm8vlm/wAnx246ZUL4WjLsXjKDswCgYIKoZIzj0EAwIwdzEgMB4GA1UEAwwXTWV0YSBXQSBGZWF0dXJlIFJvb3QgQ0ExCzAJBgNVBAYTAlVTMRMwEQYDVQQIDApDYWxpZm9ybmlhMRMwEQYDVQQHDApNZW5sbyBQYXJrMRwwGgYDVQQKDBNNZXRhIFBsYXRmb3JtcyBJbmMuMB4XDTI1MDkwNDE4MDU0OVoXDTI3MDkwNDE4MDU0OVoweTEiMCAGA1UEAwwZTWV0YSBXQSBTUyBJbnQgQ0EgMjAyNS0wOTELMAkGA1UEBhMCVVMxEzARBgNVBAgMCkNhbGlmb3JuaWExEzARBgNVBAcMCk1lbmxvIFBhcmsxHDAaBgNVBAoME01ldGEgUGxhdGZvcm1zIEluYy4wWTATBgcqhkjOPQIBBggqhkjOPQMBBwNCAATs+c+UVhvMBZzu4AHndKKTZASPLp2vUt1g84aUpdOFqmqCs5KEJ8Sxhi8F9GX4P7rPLjfOwfFJRA6yrp+2cX0zo4IBgzCCAX8wHQYDVR0OBBYEFO81YRGUWbuc0xuufO+lFiYAOjGOMIG0BgNVHSMEgawwgamAFNO7KMTVSYUxkL6VS3LyWJw7m76zoXukeTB3MSAwHgYDVQQDDBdNZXRhIFdBIEZlYXR1cmUgUm9vdCBDQTELMAkGA1UEBhMCVVMxEzARBgNVBAgMCkNhbGlmb3JuaWExEzARBgNVBAcMCk1lbmxvIFBhcmsxHDAaBgNVBAoME01ldGEgUGxhdGZvcm1zIEluYy6CFALbuULsZlYXxk/Cz5I35uNJkpdAMA4GA1UdDwEB/wQEAwIBhjASBgNVHRMBAf8ECDAGAQH/AgEAMEUGA1UdHwQ+MDwwOqA4oDaGNGh0dHBzOi8vbWV0YS5wdWJsaWNrZXlpbmZyYS5jb20vYXJsL3doYXRzYXBwX2ZlYXR1cmUwIAYIKwYBBQUHAQEEFDASMBAGCCsGAQUFBzABhgROb25lMBoGCWCGSAGG+EIBDQQNFgtPbmNhbGw6IHBraTAKBggqhkjOPQQDAgNJADBGAiEAq7Ycf2W/cSA2Ni3L0sgYmPmlRxkPcMgOm+ZRgkiQsdwCIQD2XRUvySFSRYJSfyQW2m4ka8N9gJ8KRMD1KTwyXghXHQ=='
            ]
        }
    ]
};

const DEFAULT_STEP_ENTRIES = [
    {
        __typename: 'GenAIStepThoughtEntry',
        header: '# Test 123',
        body: 'George foid the Breathless'
    },
    {
        __typename: 'GenAIStepThoughtEntry',
        header: 'lulll',
        body: 'blabla'
    },
    {
        __typename: 'GenAIStepThoughtEntry',
        header: 'Gooning',
        body: 'blablabla'
    }
];

function buildQuotedContextInfo(quoted, botUserId = '') {
    if (!quoted?.key?.id || !quoted?.message) return {};
    const rawParticipant = quoted.key.fromMe
        ? (botUserId ? jidNormalizedUser(botUserId) : (quoted.key.participant || quoted.key.remoteJid))
        : (quoted.participant || quoted.key.participant || quoted.key.remoteJid);
    return {
        stanzaId: quoted.key.id,
        ...(rawParticipant ? { participant: rawParticipant } : {}),
        quotedMessage: quoted.message,
        quotedType: 0
    };
}

function buildThinking2Payload(customTitle = 'Denkt nach', stepEntries = null, responseId = 'thoughts-test-001', opts = {}) {
    const steps = (Array.isArray(stepEntries) && stepEntries.length > 0) ? stepEntries : DEFAULT_STEP_ENTRIES;
    const quotedCtx = buildQuotedContextInfo(opts.quoted, opts.botUserId);

    const data = {
        __typename: 'GenAIUnifiedResponse',
        response_id: responseId,
        sections: [
            {
                __typename: 'GenAIUnifiedResponseSection',
                view_model: {
                    __typename: 'GenAISingleLayoutViewModel',
                    primitive: {
                        __typename: 'GenAIMarkdownTextUXPrimitive',
                        text: ''
                    }
                }
            },
            {
                __typename: 'GenAIUnifiedResponseSection',
                view_model: {
                    __typename: 'GenAISingleLayoutViewModel',
                    primitive: {
                        __typename: 'GenAIBotProgressStatusPrimitive',
                        title: customTitle,
                        is_in_progress: true,
                        icon: 'THINKING'
                    }
                }
            }
        ],
        embedded_screens: [
            {
                __typename: 'FOAUnifiedResponseEmbeddedScreen',
                title: 'Thoughts',
                content: [
                    {
                        __typename: 'FOAEmbeddedScreenContentTabbed',
                        tabs: [
                            {
                                __typename: 'FOAUnifiedResponseTab',
                                id: 'steps',
                                tab_header: 'Thoughts',
                                sections: [],
                                step_entries: steps
                            }
                        ]
                    }
                ]
            }
        ]
    };

    return {
        botForwardedMessage: {
            message: {
                richResponseMessage: {
                    submessages: [],
                    messageType: 1,
                    unifiedResponse: {
                        data: Buffer.from(JSON.stringify(data)).toString('base64')
                    },
                    contextInfo: {
                        forwardingScore: 3,
                        isForwarded: true,
                        forwardedAiBotMessageInfo: {
                            botJid: '259786046210223@bot'
                        },
                        forwardOrigin: 4,
                        ...quotedCtx
                    }
                }
            }
        },
        messageContextInfo: {
            messageSecret: 'cSAAZsNHTS8MowycXjzHyl8FiLtXC0eXAK6Bbb4uUJE=',
            deviceListMetadata: {},
            deviceListMetadataVersion: 2,
            botMetadata: {
                verificationMetadata: THINKING_VERIFICATION_METADATA
            }
        }
    };
}

async function sendThinking2(sock, targetJid, customTitle = 'Denkt nach', stepEntries = null, opts = {}) {
    const payload = buildThinking2Payload(customTitle, stepEntries, opts.responseId || 'thoughts-test-001', {
        quoted: opts.quoted,
        botUserId: sock.user?.id
    });
    const msgId = generateMessageIDV2(sock.user?.id);
    const wam = generateWAMessageFromContent(targetJid, payload, {
        messageId: msgId,
        additionalAttributes: { type: 'text' }
    });
    await sock.relayMessage(targetJid, wam.message, { messageId: msgId });
    return wam;
}

module.exports = {
    name: 'thinking2',
    aliases: ['think2', 'thought', 'thoughts', 'thought2'],
    description: 'Meta AI Native Thoughts & Step Entries Sheet (FOAUnifiedResponseEmbeddedScreen)',
    async execute({ sock, from, msg, chat, args }) {
        const targetJid = from || chat || msg?.key?.remoteJid;
        try {
            if (msg?.key) {
                await sock.sendMessage(targetJid, { react: { text: '🧠', key: msg.key } }).catch(() => {});
            }
            let customTitle = 'Denkt nach';
            let stepEntries = null;

            if (args && args.length) {
                const raw = args.join(' ').trim();
                if (raw.includes('|')) {
                    const parts = raw.split('|').map(s => s.trim()).filter(Boolean);
                    customTitle = parts[0] || 'Denkt nach';
                    if (parts.length > 1) {
                        stepEntries = parts.slice(1).map((p, idx) => {
                            const colonIdx = p.indexOf(':');
                            if (colonIdx !== -1) {
                                return {
                                    __typename: 'GenAIStepThoughtEntry',
                                    header: p.substring(0, colonIdx).trim(),
                                    body: p.substring(colonIdx + 1).trim()
                                };
                            }
                            return {
                                __typename: 'GenAIStepThoughtEntry',
                                header: `Tahap ${idx + 1}`,
                                body: p
                            };
                        });
                    }
                } else {
                    customTitle = raw;
                }
            }

            const wam = await sendThinking2(sock, targetJid, customTitle, stepEntries, { quoted: msg });
            console.log(`[THINKING2] Meta AI Thoughts sent to ${targetJid} (id: ${wam?.key?.id})`);
            return wam;
        } catch (err) {
            console.error('[THINKING2] Error sending thinking2:', err);
            await sock.sendMessage(targetJid, { text: `❌ Gagal mengirim thinking2: ${err.message}` }, { quoted: msg }).catch(() => {});
        }
    },
    async run({ sock, m, from, chat, args }) {
        const targetJid = from || chat || m?.key?.remoteJid;
        const raw = (args && args.length) ? args.join(' ').trim() : '';
        let customTitle = raw || 'Denkt nach';
        return await sendThinking2(sock, targetJid, customTitle, null, { quoted: m });
    },
    sendThinking2,
    buildThinking2Payload,
    buildQuotedContextInfo,
    DEFAULT_STEP_ENTRIES,
    THINKING_VERIFICATION_METADATA
};

