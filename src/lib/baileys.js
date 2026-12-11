/**
 * Baileys Engine & Rich Primitives Wrapper
 * 
 * Menyediakan seluruh export standar @whiskeysockets/baileys sekaligus
 * generator konten primitif Meta AI native:
 * - generateCodeBlockContent(codeText, quoted, options) -> { message, messageId }
 * - generateTableContent(title, headers, rows, quoted, options) -> { message, messageId }
 * - generateTableContentV2(tableData, quoted, options) -> { message, messageId }
 */

'use strict';

const crypto = require('crypto');
const baileys = require('@whiskeysockets/baileys');
const { tokenizer, toTableMetadata, newLayout, generateVerificationMetadata } = require('./builder/utils/PayloadHelper');
const Tools = require('./builder/utils/Tools');

/**
 * Generate Native Meta AI CodeBlock Message Content
 */
function generateCodeBlockContent(codeText, quoted, { language = 'javascript', title = '', footer = '' } = {}) {
    const meta = tokenizer(codeText || '', language);
    const messageId = baileys.generateMessageIDV2();
    const responseId = crypto.randomUUID();
    const botResponseId = crypto.randomUUID();

    const sections = [
        newLayout('Single', {
            language,
            code_blocks: meta.unified_codeBlock,
            __typename: 'GenAICodeUXPrimitive'
        })
    ];

    if (footer) {
        sections.push(newLayout('Single', {
            text: footer,
            __typename: 'GenAIMetadataTextPrimitive'
        }));
    }

    const submessages = [
        {
            messageType: 5,
            codeMetadata: {
                codeLanguage: language,
                codeBlocks: meta.codeBlock
            }
        }
    ];

    const qObj = quoted ? {
        stanzaId: quoted?.key?.id || quoted?.id,
        participant: quoted?.key?.participant || quoted?.participant || quoted?.key?.remoteJid,
        quotedType: 0,
        quotedMessage: typeof quoted === 'object' && quoted !== null ? (quoted.message ?? quoted) : undefined
    } : {};

    const message = {
        messageContextInfo: {
            deviceListMetadata: {},
            deviceListMetadataVersion: 2,
            botMetadata: {
                messageDisclaimerText: title || '',
                verificationMetadata: generateVerificationMetadata(),
                botResponseId
            }
        },
        botForwardedMessage: {
            message: {
                richResponseMessage: {
                    messageType: 1,
                    submessages,
                    unifiedResponse: {
                        data: Buffer.from(Tools.stringifyEscaped({ response_id: responseId, sections })).toString('base64')
                    },
                    contextInfo: {
                        forwardingScore: 1,
                        isForwarded: true,
                        forwardedAiBotMessageInfo: { botJid: '867051314767696@bot' },
                        forwardOrigin: 4,
                        ...qObj
                    }
                }
            }
        }
    };

    return { message, messageId };
}

/**
 * Generate Native Meta AI Table Message Content
 */
function generateTableContent(title, headers, rows, quoted, options = {}) {
    const fullTable = [headers || [], ...(rows || [])];
    const meta = toTableMetadata(fullTable, { hyperlink: true, citation: true, latex: true });
    const messageId = baileys.generateMessageIDV2();
    const responseId = crypto.randomUUID();
    const botResponseId = crypto.randomUUID();

    const sections = [
        newLayout('Single', {
            rows: meta.unified_rows,
            __typename: 'GenATableUXPrimitive'
        })
    ];

    if (options.footer) {
        sections.push(newLayout('Single', {
            text: options.footer,
            __typename: 'GenAIMetadataTextPrimitive'
        }));
    }

    const submessages = [
        {
            messageType: 4,
            tableMetadata: {
                title: title || meta.title || 'Table',
                rows: meta.rows
            }
        }
    ];

    const qObj = quoted ? {
        stanzaId: quoted?.key?.id || quoted?.id,
        participant: quoted?.key?.participant || quoted?.participant || quoted?.key?.remoteJid,
        quotedType: 0,
        quotedMessage: typeof quoted === 'object' && quoted !== null ? (quoted.message ?? quoted) : undefined
    } : {};

    const message = {
        messageContextInfo: {
            deviceListMetadata: {},
            deviceListMetadataVersion: 2,
            botMetadata: {
                messageDisclaimerText: options.headerText || title || '',
                verificationMetadata: generateVerificationMetadata(),
                botResponseId
            }
        },
        botForwardedMessage: {
            message: {
                richResponseMessage: {
                    messageType: 1,
                    submessages,
                    unifiedResponse: {
                        data: Buffer.from(Tools.stringifyEscaped({ response_id: responseId, sections })).toString('base64')
                    },
                    contextInfo: {
                        forwardingScore: 1,
                        isForwarded: true,
                        forwardedAiBotMessageInfo: { botJid: '867051314767696@bot' },
                        forwardOrigin: 4,
                        ...qObj
                    }
                }
            }
        }
    };

    return { message, messageId };
}

/**
 * Generate Native Meta AI Table Message Content V2
 */
function generateTableContentV2(tableData, quoted, options = {}) {
    if (!Array.isArray(tableData) || tableData.length < 2) {
        throw new TypeError('tableData must be an array with at least title and header');
    }
    const title = String(tableData[0] || 'Tabel');
    const headerStr = String(tableData[1] || '');
    const headers = headerStr.split('|').map(s => s.trim());
    const rows = tableData.slice(2).map(r => String(r).split('|').map(s => s.trim()));
    return generateTableContent(title, headers, rows, quoted, options);
}

const baileysWrapper = {
    ...baileys,
    generateCodeBlockContent,
    generateTableContent,
    generateTableContentV2
};

async function initBaileys() {
    return baileysWrapper;
}

function getBaileys() {
    return baileysWrapper;
}

module.exports = {
    ...baileysWrapper,
    initBaileys,
    getBaileys
};
