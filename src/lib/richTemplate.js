'use strict';

/**
 * richTemplate.js — Satu file template lengkap untuk semua jenis pesan Rich UI WhatsApp.
 * Tinggal import & panggil tanpa perlu merakit builder satu per satu.
 */

const { AIRich, ButtonV2, SliderBuilder } = require('./MessageBuilder');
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

async function sendRichLatex(sock, jid, { title, latex, footer, quoted } = {}) {
    const rich = createRich(sock, { footer });
    if (title) rich.addText(title);
    rich.addLatex(latex);
    return rich.send(jid, { quoted });
}

async function sendRichThinking(sock, jid, { text = 'Sedang memproses...', footer, quoted } = {}) {
    const rich = createRich(sock, { footer });
    if (typeof rich.addThinking === 'function') rich.addThinking(text);
    else rich.addText(text);
    return rich.send(jid, { quoted });
}

async function sendRichImage(sock, jid, { url, caption = '', footer, quoted } = {}) {
    const rich = createRich(sock, { footer });
    if (caption) rich.addText(caption);
    if (typeof rich.addImage === 'function') rich.addImage(url);
    return rich.send(jid, { quoted });
}

async function sendRichProductCard(sock, jid, { title, price, url, imageUrl, footer, quoted } = {}) {
    const rich = createRich(sock, { footer });
    if (typeof rich.addProductCard === 'function') {
        rich.addProductCard({ title, price, url, imageUrl });
    } else {
        rich.addText(`*${title}*\n${price || ''}\n${url || ''}`.trim());
    }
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

async function sendRichCarousel(sock, jid, { body = '', footer = '', cards = [], quoted } = {}) {
    const slider = new SliderBuilder(sock, { quoted });
    if (body) slider.setBody(body);
    if (footer) slider.setFooter(footer);
    for (const c of cards) slider.addCard(c);
    return slider.send(jid);
}

async function sendRichList(sock, jid, opts) {
    return sendList(sock, jid, opts);
}

module.exports = {
    AIRich,
    ButtonV2,
    SliderBuilder,
    A2UI,
    createRich,
    sendRichText,
    sendRichTable,
    sendRichCode,
    sendRichLatex,
    sendRichThinking,
    sendRichImage,
    sendRichProductCard,
    sendRichButtons,
    sendRichCarousel,
    sendRichList,
    sendButtons,
    sendA2UI,
};
