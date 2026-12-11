'use strict';

const crypto = require('crypto');
const { generateMessageIDV2, proto } = require('@whiskeysockets/baileys');

const MESSAGE_EDIT_TYPE = proto.Message.ProtocolMessage.Type.MESSAGE_EDIT || 14;

/**
 * Helper untuk parsing input .copyui yang mendukung:
 * 1. Tag berpasangan keren:
 *    [copyui] <pesan copy> [/copyui] atau [copy] <pesan copy> [/copy]
 *    Contoh: .copyui Halo semua! [copyui] SALIN-KODE-123 [/copyui] Selesai
 * 2. Multi-line .copyui:
 *    .copyui pesan 1
 *    .copyui pesan 2
 * 3. Argumen tanda petik ganda ganda ("..." "..."):
 *    .copyui "pesan 1" "pesan 2"
 *    (hanya deteksi di awal dan akhir, abaikan petik di tengah)
 * 4. Tag tunggal [copyui] / [copy]
 * 5. Normalisasi smart quotes HP (“ ” -> " )
 */
function parseCopyUiInput(fullText, args = []) {
    let isQuoted = false;
    let text = typeof fullText === 'string' ? fullText : '';

    if (Array.isArray(args) && args.some(a => /^(?:--|-)(?:quoted|q)$/i.test(a))) {
        isQuoted = true;
    }
    if (/(?:^|\s)(?:--|-)(?:quoted|q)(?:\s|$)/i.test(text)) {
        isQuoted = true;
        text = text.replace(/(?:^|\s)(?:--|-)(?:quoted|q)(?:\s|$)/gi, ' ');
    }

    // Normalisasi smart quotes HP (“ ” -> " )
    text = text.replace(/[\u201C\u201D]/g, '"');

    // 1. Cek multi-line command (contoh: .copyui pesan 1 \n .copyui pesan 2)
    const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const copyuiLineRegex = /^[./!#]?copyui\b/i;
    const allLinesAreCmd = lines.length > 1 && lines.every(l => copyuiLineRegex.test(l));

    if (allLinesAreCmd) {
        const sections = lines.map(line => {
            let clean = line.replace(copyuiLineRegex, '').trim();
            if (clean.startsWith('"') && clean.endsWith('"') && clean.length >= 2) {
                clean = clean.slice(1, -1);
            }
            return {
                text: clean,
                isCopy: true
            };
        }).filter(s => s.text.length > 0);

        if (sections.length > 0) {
            return { isQuoted, sections };
        }
    }

    // 2. Bersihkan prefix command pertama
    let raw = text.replace(/^\s*[./!#]?copyui\b\s*/i, '').trim();

    if (!raw && Array.isArray(args) && args.length > 0) {
        const cleanArgs = args.filter(a => !/^(?:--|-)(?:quoted|q)$/i.test(a));
        raw = cleanArgs.join(' ').trim().replace(/[\u201C\u201D]/g, '"');
    }

    if (!raw) {
        return { isQuoted, sections: [] };
    }

    // 3. Format Tag Pasangan: [copyui] <pesan> [/copyui] atau [copy] <pesan> [/copy]
    const hasPairTag = /\[(?:copyui|copy)\][\s\S]*?\[\/(?:copyui|copy)\]/i.test(raw);
    if (hasPairTag) {
        const tagPairRegex = /\[(?:copyui|copy)\]([\s\S]*?)\[\/(?:copyui|copy)\]/gi;
        const sections = [];
        let lastIdx = 0;
        let match;

        while ((match = tagPairRegex.exec(raw)) !== null) {
            if (match.index > lastIdx) {
                let beforeText = raw.slice(lastIdx, match.index).trim();
                if (beforeText.startsWith('"') && beforeText.endsWith('"') && beforeText.length >= 2) {
                    beforeText = beforeText.slice(1, -1).trim();
                }
                if (beforeText) {
                    sections.push({ text: beforeText, isCopy: false });
                }
            }

            let insideText = match[1].trim();
            if (insideText.startsWith('"') && insideText.endsWith('"') && insideText.length >= 2) {
                insideText = insideText.slice(1, -1).trim();
            }
            if (insideText) {
                sections.push({ text: insideText, isCopy: true });
            }

            lastIdx = tagPairRegex.lastIndex;
        }

        if (lastIdx < raw.length) {
            let afterText = raw.slice(lastIdx).trim();
            if (afterText.startsWith('"') && afterText.endsWith('"') && afterText.length >= 2) {
                afterText = afterText.slice(1, -1).trim();
            }
            if (afterText) {
                sections.push({ text: afterText, isCopy: false });
            }
        }

        if (sections.length > 0) {
            return { isQuoted, sections };
        }
    }

    const hasQuotes = raw.includes('"');
    const hasCopyuiTag = /\[(?:copyui|copy)\]/i.test(raw);

    // 4. Ada tag [copyui] pembuka tanpa penutup & tanpa tanda kutip
    if (hasCopyuiTag && !hasQuotes) {
        const tagRegex = /\[(?:copyui|copy)\]/gi;
        const parts = [];
        let lastIdx = 0;
        let match;

        while ((match = tagRegex.exec(raw)) !== null) {
            if (match.index > lastIdx) {
                const prefixText = raw.slice(lastIdx, match.index).trim();
                if (prefixText) {
                    parts.push({ text: prefixText, isCopy: lastIdx > 0 });
                }
            }
            lastIdx = tagRegex.lastIndex;
        }

        if (lastIdx < raw.length) {
            const remainingText = raw.slice(lastIdx).trim();
            if (remainingText) {
                parts.push({ text: remainingText, isCopy: true });
            }
        }

        if (parts.length > 0) {
            return { isQuoted, sections: parts };
        }
    }

    // 5. Format dengan tanda kutip " (dengan atau tanpa [copyui])
    if (hasQuotes) {
        const parsedSections = parseQuotedAndTagged(raw);
        if (parsedSections.length > 0) {
            return { isQuoted, sections: parsedSections };
        }
    }

    // 6. Pesan tunggal biasa (fallback)
    return {
        isQuoted,
        sections: [
            {
                text: raw,
                isCopy: true
            }
        ]
    };
}

function parseQuotedAndTagged(raw) {
    const sections = [];
    const hasTag = /\[(?:copyui|copy)\]/i.test(raw);

    let i = 0;
    const len = raw.length;

    while (i < len) {
        while (i < len && /\s/.test(raw[i])) i++;
        if (i >= len) break;

        let isTagged = false;
        const tagMatch = raw.slice(i).match(/^\[(?:copyui|copy)\]/i);
        if (tagMatch) {
            isTagged = true;
            i += tagMatch[0].length;
            while (i < len && /\s/.test(raw[i])) i++;
            if (i >= len) break;
        }

        if (raw[i] === '"') {
            i++;
            const contentStart = i;
            let contentEnd = -1;

            let searchIdx = i;
            while (searchIdx < len) {
                const quoteIdx = raw.indexOf('"', searchIdx);
                if (quoteIdx === -1) {
                    contentEnd = len;
                    i = len;
                    break;
                }

                const afterQuote = raw.slice(quoteIdx + 1);
                const isEndOfSegment = /^\s*(?:\[(?:copyui|copy)\]|(?:"|$))/i.test(afterQuote);

                if (isEndOfSegment) {
                    contentEnd = quoteIdx;
                    i = quoteIdx + 1;
                    break;
                } else {
                    searchIdx = quoteIdx + 1;
                }
            }

            if (contentEnd === -1) contentEnd = len;
            const content = raw.slice(contentStart, contentEnd);
            if (content) {
                sections.push({
                    text: content,
                    isCopy: hasTag ? isTagged : true
                });
            }
        } else {
            let nextStop = len;
            const nextTagMatch = raw.slice(i).match(/\[(?:copyui|copy)\]/i);
            const nextTagIdx = nextTagMatch ? i + nextTagMatch.index : -1;
            const nextQuoteIdx = raw.indexOf('"', i);

            const candidates = [];
            if (nextTagIdx !== -1) candidates.push(nextTagIdx);
            if (nextQuoteIdx !== -1) candidates.push(nextQuoteIdx);

            if (candidates.length > 0) {
                nextStop = Math.min(...candidates);
            }

            const unquotedContent = raw.slice(i, nextStop).trim();
            if (unquotedContent) {
                sections.push({
                    text: unquotedContent,
                    isCopy: hasTag ? isTagged : true
                });
            }
            i = nextStop;
        }
    }

    return sections;
}

module.exports = {
    name: 'copyui',
    description: 'Kirim teks AI Rich UI dengan tombol Copy to Clipboard ganda/multi section. Mendukung tag [copyui]...[/copyui] dan tanda kutip.',
    async execute({ sock, from, msg, args, text }) {
        try {
            const rawText = (typeof text === 'string' && text.trim()) ? text : (Array.isArray(args) ? args.join(' ') : String(args || ''));
            let { isQuoted, sections: parsedSections } = parseCopyUiInput(rawText, args);

            if (!parsedSections || parsedSections.length === 0) {
                const quotedCtx = msg?.message?.extendedTextMessage?.contextInfo;
                let quotedText = '';
                if (quotedCtx?.quotedMessage?.conversation) {
                    quotedText = quotedCtx.quotedMessage.conversation;
                } else if (quotedCtx?.quotedMessage?.extendedTextMessage?.text) {
                    quotedText = quotedCtx.quotedMessage.extendedTextMessage.text;
                } else if (quotedCtx?.quotedMessage?.imageMessage?.caption) {
                    quotedText = quotedCtx.quotedMessage.imageMessage.caption;
                } else if (quotedCtx?.quotedMessage?.videoMessage?.caption) {
                    quotedText = quotedCtx.quotedMessage.videoMessage.caption;
                }

                if (quotedText) {
                    const parsedReply = parseCopyUiInput(quotedText);
                    parsedSections = parsedReply.sections;
                }
            }

            if (!parsedSections || parsedSections.length === 0) {
                parsedSections = [
                    {
                        text: '`Columbina Hyposelenia`',
                        isCopy: true
                    }
                ];
            }

            const richSections = parsedSections.map(sec => {
                if (sec.isCopy) {
                    return {
                        view_model: {
                            __typename: "GenAIAddonActionLayoutViewModel",
                            addon_action_type: "COPY_TO_CLIPBOARD",
                            addon_action_alignment: "END",
                            primitives: [
                                {
                                    __typename: "GenAIMarkdownTextUXPrimitive",
                                    text: sec.text,
                                    inline_entities: []
                                }
                            ]
                        }
                    };
                } else {
                    return {
                        view_model: {
                            __typename: "GenAISingleLayoutViewModel",
                            primitive: {
                                __typename: "GenAIMarkdownTextUXPrimitive",
                                text: sec.text,
                                inline_entities: []
                            }
                        }
                    };
                }
            });

            const responseId = crypto.randomUUID();
            const botResponseId = crypto.randomUUID();

            const qObj = isQuoted && msg ? {
                stanzaId: msg.key?.id,
                participant: msg.key?.participant || msg.participant || (msg.key?.fromMe ? (sock.user?.id || sock.authState?.creds?.me?.id) : msg.key?.remoteJid),
                quotedType: 0,
                quotedMessage: msg.message?.ephemeralMessage?.message || msg.message?.viewOnceMessage?.message || msg.message
            } : {};

            const payload = {
                messageContextInfo: {
                    deviceListMetadata: {},
                    deviceListMetadataVersion: 2,
                    botMetadata: {
                        messageDisclaimerText: "",
                        botResponseId: botResponseId,
                        verificationMetadata: {
                            proofs: [
                                {
                                    version: 1,
                                    useCase: 1,
                                    signature: "TklYRUwuTWVzc2FnZUJ1aWxkZXJWMTAwMDAwLVZlcmlmaWNhdGlvblNpZ25hdHVyZS5NZXRhZGF0YQAjaUJ3zw==",
                                    certificateChain: [
                                        "TklYRUwuTWVzc2FnZUJ1aWxkZXJWMTAwMDAwLUNlcnRpZmljYXRlQ2hhaW4uTWV0YWRhdGEkDwkSfTiT2FJXF0uvLUDnX7jpVYnyhsDr2/Y8XcXuCijqL+TnwYFtwTr3aQ7j89DRy++YpJt1gDF8PNBFnOlV5c9JdgYTcPIxHRp3+8ZZWoBNvACN9XIe8xpEMcICwYaGd5zwwqEojhQ7BrWyE29c0iMUr3r6BH+IzQhtpIH6nsJ0bY4vT40QPQu+GqgccCBe6eTAdeYcUKmeUJZkOfIVL1YfYlHtWnxGiBHgd8tR/njUY/LfeeugOBGrefRwOdvAMC/HKSYEg/facHECYPnzpVE0WUQdfUwqvWUui6zsyoXxWohF7rKPV4P77fH0PF8Obyt5hSuAWitK8loyPJ5pT6ojvYWAQflyQ1X3cxwmrAFRLzLWMMZTXHreAQvmfSjd78OyopQlsAK4tzRKViyS8XWJCAVUYp2LRCSru8YT59OkHhUth65W9JVH/S8ctkkQ9abO7m+BuoUvVo0if7EGqsbtConAbwjQEobWKOsEAgiQSiVHtos3osKqL1+/kRRzQocjsZcq1p7CEQHgz4K6/jq1tyMgwHRRXBulTp4bByYRdCkyj/KzipGdSsAv1XXZrm6FOcMkvhFl2rL8ed/Gg28jiOv8EVdiWIazDK9SXLFCZlsSbp7y57/+Wi6JKjIMbGCilSDpPSVmbRjojGXFFwy1rku79ZJlz6ir/8TgMfDybipDcsqChQVs6bYiMcqeb6PaWV/nXPJjR0o//4pIKXquKH6I3Xil9eRU9I5TLriprAkwIS33Nvf/WKBKXUBS40l2dKUk2lcVQgmvLZLyXV9jNQG8VZ/9+Krr+lknTqSGDrzpo3aP7S+hnhGm08geue2ppExl",
                                        "TklYRUwuTWVzc2FnZUJ1aWxkZXJWMTAwMDAwLUNlcnRpZmljYXRlQ2hhaW4uTWV0YWRhdGGMwYH4k0umZtHbEVoP28wWpmwqU6gpdIqyZmgHFuHHJ0Hh7h7/6RfaRuhysoDnOq9tvwKrWHgXuKcs6ll7BPtNr6RRtN/9u877zBe4hkWUOSZH+5UF+tqsq412fgs8X1HXumJBi71Yhf8pVm2HxHPCPySCIDlEYY7G3B7Y5d5O82DoVP6o6UNVgIdjGXfYMi6lqxvEwpP0IKM9rGBH01dsHg05qytQ005JqUc66Xv68K7n3Bx5DYLFJw5gDXyxwvJM02bsajl68GACfHQDmGlzmVeiCivh/I9/CfqV5bwz+uD1wvVcZwVjSwX+6/IXg4bk2rwQSTCqgK/fmceqZkpztAF0dkSjjb38rM3OmhaioA+UcsG+9j6NRxvGWh//Rv74XUbtl+spQI7Vs5uAquGYuTImqhjt73nrs8Ws1N/iB2cghusOZXfecB/c5AEQPlCeKjPnKHJ2+gMVeFHsvNWPVg1N3R02E6fLPOUCSvzbVY+Hae6w/bHniUl1xrKKR1PMREq6cUSSnJK4/BS0596lUkfA3oS29pMhdosuxXkjHmxPDdCBpZhsbiIZxszr5ixWNP7yNU4kGwhAxneixy1jS2ejTZ89sCDUJRpb+/3F3OqCP1ha2ODzMEZcLay4mq66HdtYOgTE9KLfr2OqqA+DAnLvUTPmIBhB1laXpCYCMgCZgUTVq0nHf0mAQdE1ECfOzU9mYY6+8AyrpGeuWNq+f+P473WSNJDZ9hTCdvebybSrdpOICtqpQhMev0HDiejvBdORAZGBKtJqVO5FzMnOTbn13BiRgai9DiixgQKhTAvniWpWfTvU/lCRsjCXT9Hvt7YaZGuYiLFmZeEGrAnNBBrxKNr+OdaHXPGtBtpvvrfcaNVnQLfV7tkOu0CUigZAVHWyWRbs6XjWGEbbU2mprqClPDTG1BUbwn1yx9p+KueJ/geqHffsPoDJI60OF5KyP0aiHPuUftzrnOCwkM7+sNjAWkp3C+2j5AYt66AjHSEEyk7cDU70otcn5Wi0X/p2xh9Lv4FBlI8DB1+SufpVLXRi+3ibPwiHFigEIsHKQZr+YSETreKJUdWuov1pcXZx0HYd+JJlaK5CbCktxH8h11tvAQDUNA=="
                                    ]
                                }
                            ]
                        }
                    }
                },
                botForwardedMessage: {
                    message: {
                        richResponseMessage: {
                            messageType: 1,
                            unifiedResponse: {
                                data: Buffer.from(JSON.stringify({
                                    response_id: responseId,
                                    sections: richSections
                                })).toString('base64')
                            },
                            contextInfo: {
                                forwardingScore: 1,
                                isForwarded: true,
                                forwardedAiBotMessageInfo: {
                                    botJid: "867051314767696@bot"
                                },
                                forwardOrigin: 4,
                                ...qObj
                            }
                        }
                    }
                }
            };

            // Step 1: Generate unique Message ID & Key
            const msgId = generateMessageIDV2(sock.user?.id);
            const key = { remoteJid: from, fromMe: true, id: msgId };

            // Step 2: Kirim initial message
            await sock.relayMessage(from, payload, { messageId: msgId, ...(isQuoted && msg ? { quoted: msg } : {}) });

            // Step 3: Micro-poke Edit (Auto-Unduh / Auto-Render trigger)
            await new Promise(r => setTimeout(r, 150));
            await sock.relayMessage(from, {
                botForwardedMessage: {
                    message: {
                        protocolMessage: {
                            key,
                            type: MESSAGE_EDIT_TYPE,
                            timestampMs: Date.now(),
                            editedMessage: payload
                        }
                    }
                }
            }, {}).catch(() => {});

        } catch (err) {
            console.error('[COPYUI] Error:', err);
            const errMsg = `❌ Terjadi kesalahan: ${err.message}`;
            if (msg) {
                await sock.sendMessage(from, { text: errMsg }, { quoted: msg }).catch(() => {});
            } else {
                await sock.sendMessage(from, { text: errMsg }).catch(() => {});
            }
        }
    }
};

