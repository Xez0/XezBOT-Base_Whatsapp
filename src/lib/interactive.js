/**
 * Interactive Messages Helper
 * 
 * Uses @ryuu-reinzz/button-helper with a compatibility patch:
 * The helper looks for "baileys" package but we use "@whiskeysockets/baileys".
 * We manually provide the needed functions.
 */
const { 
    generateWAMessageFromContent, 
    proto, 
    normalizeMessageContent, 
    isJidGroup,
    generateMessageIDV2
} = require('@whiskeysockets/baileys');

/**
 * Build the binary node tree WhatsApp expects for interactive/native-flow buttons.
 * Adapted from @ryuu-reinzz/button-helper/helpers/buttons.js getButtonArgs()
 */
function getButtonArgs(message) {
    if (message?.interactiveMessage?.nativeFlowMessage) {
        return {
            tag: 'biz',
            attrs: {},
            content: [{
                tag: 'interactive',
                attrs: { v: '1', type: 'native_flow' },
                content: []
            }]
        };
    }
    if (message?.buttonsMessage || message?.listMessage) {
        return {
            tag: 'biz',
            attrs: {},
            content: [{
                tag: 'interactive',
                attrs: { v: '1', type: 'native_flow' },
                content: []
            }]
        };
    }
    return null;
}

/**
 * Kirim pesan dengan Quick Reply / CTA Buttons
 */
async function sendButtons(sock, jid, options) {
    const { body, footer, buttons, header, location, quoted, contextInfo, horizontal } = options;

    const isHorizontal = !location && !!(horizontal || (
        buttons && buttons.length === 2 && 
        buttons.every(b => !b.type || b.type === 'quick_reply')
    ));

    const nativeButtons = buttons.map(btn => {
        if (btn.type === 'url') {
            return {
                name: 'cta_url',
                buttonParamsJson: JSON.stringify({
                    display_text: btn.display_text,
                    url: btn.url
                })
            };
        } else if (btn.type === 'copy') {
            return {
                name: 'cta_copy',
                buttonParamsJson: JSON.stringify({
                    display_text: btn.display_text,
                    copy_code: btn.copy_code
                })
            };
        } else if (btn.type === 'reminder') {
            return {
                name: 'cta_reminder',
                buttonParamsJson: JSON.stringify({
                    display_text: btn.display_text || 'Ingatkan Saya'
                })
            };
        } else if (btn.type === 'call') {
            return {
                name: 'cta_call',
                buttonParamsJson: JSON.stringify({
                    display_text: btn.display_text,
                    phone_number: btn.phone_number
                })
            };
        } else if (btn.type === 'select') {
            const params = {
                title: btn.display_text,
                sections: btn.sections || []
            };
            if (btn.icon) params.icon = btn.icon;
            return {
                name: 'single_select',
                buttonParamsJson: JSON.stringify(params)
            };
        } else {
            return {
                name: 'quick_reply',
                buttonParamsJson: JSON.stringify({
                    display_text: btn.display_text,
                    id: btn.id
                })
            };
        }
    });

    if (isHorizontal) {
        nativeButtons.unshift({ name: '' });
    }

    try {
        const res = await _sendInteractive(sock, jid, {
            body: body || '',
            footer: footer || '',
            header: header || '',
            location: location || null,
            buttons: nativeButtons,
            messageParamsJson: options.messageParamsJson || (isHorizontal ? '{}' : '')
        }, { quoted, contextInfo, horizontal: isHorizontal });
        console.log('[interactive] Buttons sent OK');
        return res;
    } catch (e) {
        console.error('[interactive] Buttons failed:', e.message);
        // Fallback: plain text
        const fallbackText = [body, footer].filter(Boolean).join('\n\n');
        return await sock.sendMessage(jid, {
            text: fallbackText,
            contextInfo: {
                forwardingScore: 999,
                isForwarded: true,
                ...(contextInfo || {})
            }
        }, { quoted: quoted || undefined });
    }
}

/**
 * Kirim pesan dengan List / Single Select
 */
async function sendList(sock, jid, options) {
    const { body, footer, buttonText, sections, header, quoted, contextInfo } = options;

    try {
        await _sendInteractive(sock, jid, {
            body: body || '',
            footer: footer || '',
            header: header || '',
            buttons: [{
                name: 'single_select',
                buttonParamsJson: JSON.stringify({
                    title: buttonText || 'Pilih',
                    sections: sections
                })
            }]
        }, { quoted, contextInfo });
        console.log('[interactive] List sent OK');
    } catch (e) {
        console.error('[interactive] List failed:', e);
        // Fallback: plain text
        let listText = body + '\n\n';
        for (const section of sections) {
            listText += `*${section.title}*\n`;
            for (const row of section.rows) {
                listText += `▸ ${row.title}${row.description ? ' - ' + row.description : ''}\n  _Ketik:_ ${row.id}\n`;
            }
            listText += '\n';
        }
        listText += footer || '';
        await sock.sendMessage(jid, { 
            text: listText,
            contextInfo: {
                forwardingScore: 999,
                isForwarded: true,
                ...(contextInfo || {})
            }
        }, { quoted: quoted || undefined });
    }
}

/**
 * Internal: Send interactive message with proper binary node injection.
 * This is the key part — we inject { tag: 'biz' } and { tag: 'bot' } 
 * additionalNodes into relayMessage, which makes buttons render on WhatsApp.
 */
async function _sendInteractive(sock, jid, content, options = {}) {
    const crypto = require('crypto');
    // Build interactiveMessage proto
    const interactiveContent = {
        body: proto.Message.InteractiveMessage.Body.create({ text: content.body }),
        footer: proto.Message.InteractiveMessage.Footer.create({ text: content.footer }),
        nativeFlowMessage: proto.Message.InteractiveMessage.NativeFlowMessage.create({
            buttons: content.buttons,
            messageParamsJson: content.messageParamsJson || ''
        })
    };

    if (content.location) {
        interactiveContent.header = proto.Message.InteractiveMessage.Header.create({
            title: content.location.title || content.header || '',
            subtitle: content.location.subtitle || '',
            hasMediaAttachment: true,
            locationMessage: proto.Message.LocationMessage.create({
                degreesLatitude: content.location.degreesLatitude ?? 0,
                degreesLongitude: content.location.degreesLongitude ?? 0,
                name: content.location.name || '',
                address: content.location.address || '',
                url: content.location.url || undefined,
                jpegThumbnail: content.location.jpegThumbnail || undefined
            })
        });
    } else if (content.header) {
        interactiveContent.header = proto.Message.InteractiveMessage.Header.create({
            title: content.header,
            hasMediaAttachment: false
        });
    }

    // Modern WA clients layout:
    // If horizontal mode is enabled, we use native interactiveMessage + messageSecret 
    // without viewOnceMessage wrapper (viewOnce forces vertical list layout on mobile WA).
    let msgContent;
    if (options.horizontal) {
        msgContent = {
            interactiveMessage: proto.Message.InteractiveMessage.create(interactiveContent),
            messageContextInfo: {
                messageSecret: crypto.randomBytes(32)
            }
        };
    } else {
        msgContent = {
            viewOnceMessage: {
                message: {
                    messageContextInfo: {
                        deviceListMetadata: {},
                        deviceListMetadataVersion: 2
                    },
                    interactiveMessage: proto.Message.InteractiveMessage.create(interactiveContent)
                }
            }
        };
    }

    const userJid = sock.authState?.creds?.me?.id || sock.user?.id;

    const fullMsg = generateWAMessageFromContent(jid, msgContent, {
        userJid,
        quoted: options.quoted || undefined
    });

    // Merge custom contextInfo
    if (options.contextInfo) {
        const path = fullMsg.message?.viewOnceMessage?.message?.interactiveMessage || fullMsg.message?.interactiveMessage;
        if (path) {
            path.contextInfo = {
                ...(path.contextInfo || {}),
                ...options.contextInfo
            };
        }
    }

    // Build additionalNodes for binary injection
    const additionalNodes = [];

    // The BIZ node with interactive type = native_flow
    // This is what makes WhatsApp render the buttons!
    additionalNodes.push({
        tag: 'biz',
        attrs: {},
        content: [{
            tag: 'interactive',
            attrs: { v: '1', type: 'native_flow' },
            content: [{
                tag: 'native_flow',
                attrs: { v: '9', name: 'mixed' }
            }]
        }]
    });

    // For private chats, also inject the BOT node
    if (!isJidGroup(jid)) {
        additionalNodes.push({
            tag: 'bot',
            attrs: { biz_bot: '1' }
        });
    }

    console.log('[interactive] Sending with additionalNodes:', 
        additionalNodes.map(n => ({ tag: n.tag })));

    // Relay with injected binary nodes
    await sock.relayMessage(jid, fullMsg.message, {
        messageId: fullMsg.key.id,
        additionalNodes: additionalNodes
    });

    return fullMsg;
}

/**
 * Kirim document dengan Template Buttons (Bypass method 2025)
 */
async function sendTemplateButtonsWithDocument(sock, jid, options) {
    const { document, mimetype, fileName, fileLength, pageCount, caption, footer, buttons, contextInfo, quoted } = options;
    const { proto, generateWAMessageFromContent } = require('@whiskeysockets/baileys');

    // Build Document Message
    const docMsg = proto.Message.DocumentMessage.create({
        url: "",
        mimetype: mimetype || 'application/pdf',
        title: fileName,
        fileName: fileName,
        fileLength: fileLength,
        pageCount: pageCount,
        contextInfo: contextInfo
    });

    // Build Hydrated Buttons
    const hydratedButtons = buttons.map((btn, index) => {
        if (btn.type === 'url') {
            return {
                index: index + 1,
                urlButton: { displayText: btn.display_text, url: btn.url }
            };
        } else if (btn.type === 'call') {
            return {
                index: index + 1,
                callButton: { displayText: btn.display_text, phoneNumber: btn.phone_number }
            };
        } else {
            return {
                index: index + 1,
                quickReplyButton: { displayText: btn.display_text, id: btn.id }
            };
        }
    });

    // Build Template Message
    const templateMessage = proto.Message.TemplateMessage.create({
        hydratedTemplate: {
            documentMessage: docMsg,
            hydratedContentText: caption || '',
            hydratedFooterText: footer || '',
            hydratedButtons: hydratedButtons
        }
    });

    const msgContent = {
        viewOnceMessage: {
            message: {
                messageContextInfo: {
                    deviceListMetadata: {},
                    deviceListMetadataVersion: 2
                },
                templateMessage: templateMessage
            }
        }
    };

    const userJid = sock.authState?.creds?.me?.id || sock.user?.id;
    const fullMsg = generateWAMessageFromContent(jid, msgContent, {
        userJid,
        quoted: quoted || undefined
    });

    // Karena file berupa buffer asli (5 bytes), kita perlu membiarkan Baileys mengunggahnya
    // Tapi karena kita merakit proto secara manual, Baileys tidak akan otomatis upload `fakeBuffer` ke WA CDN.
    // Solusi: Kita pakai sendMessage standard untuk uplaod media, lalu modifikasi message-nya sebelum dikirim lewat patchMessageBeforeSending!
    // Tunggu, patchMessageBeforeSending lebih mudah jika kita kembalikan ke sendMessage biasa!
}

/**
 * Kirim pesan Poll sebagai pengganti Tombol (Bypass 2026)
 * WA memblokir tombol biasa, jadi kita gunakan Poll dengan selectableCount: 1.
 */
async function sendPollButtons(sock, jid, options) {
    const { body, buttons, quoted } = options;

    const values = buttons.map(btn => btn.display_text || btn.title || btn.text || 'Opsi');

    const msg = await sock.sendMessage(jid, {
        poll: {
            name: body || 'Silakan pilih:',
            values: values,
            selectableCount: 1
        }
    }, { quoted: quoted || undefined });

    if (global.pollCache) {
        global.pollCache.set(msg.key.id, msg);
    }

    console.log('[interactive] Poll buttons sent OK');
    return msg;
}

module.exports = { sendButtons, sendList, sendTemplateButtonsWithDocument, sendPollButtons };
