'use strict';

/**
 * richTemplate.js — Satu file template untuk semua jenis pesan Rich UI WhatsApp.
 * Tinggal import & panggil tanpa perlu merakit builder satu per satu.
 */

const { AIRich, ButtonV2 } = require('./MessageBuilder');
const { sendButtons, sendList } = require('./interactive');
const { A2UI, sendA2UI } = require('./a2ui');

function createRich(sock, { footer = '', dynamic = false } = {}) {
    const rich = new AIRich(sock, { dynamic });
    if (footer) rich.setFooter(footer);
    return rich;
}

async function sendRichText(sock, jid, text, { quoted, footer } = {}) {
    return createRich(sock, { footer }).addText(text).send(jid, { quoted });
}

async function sendRichTable(sock, jid, { title, headers, rows, footer, quoted } = {}) {
    const rich = createRich(sock, { footer });
    if (title) rich.addText(title);
    rich.addTable({ headers, rows });
    return rich.send(jid, { quoted });
}

async function sendRichCode(sock, jid, { title, language = 'javascript', code, footer, quoted } = {}) {
    const rich = createRich(sock, { footer });
    if (title) rich.addText(title);
    rich.addCode(language, code);
    return rich.send(jid, { quoted });
}

async function sendRichButtons(sock, jid, { body, footer = '', buttons = [], quoted } = {}) {
    const btn = new ButtonV2(sock, { quoted });
    btn.setBody(body);
    if (footer) btn.setFooter(footer);
    for (const b of buttons) {
        if (b.url) btn.addUrl(b.label, b.url);
        else if (b.copy) btn.addCopy(b.label, b.copy);
        else btn.addQuickReply(b.label, b.id);
    }
    return btn.send(jid);
}

async function sendRichList(sock, jid, opts) {
    return sendList(sock, jid, opts);
}

module.exports = {
    AIRich,
    ButtonV2,
    A2UI,
    createRich,
    sendRichText,
    sendRichTable,
    sendRichCode,
    sendRichButtons,
    sendRichList,
    sendButtons,
    sendA2UI,
};
