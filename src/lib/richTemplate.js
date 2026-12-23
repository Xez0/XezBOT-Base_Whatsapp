'use strict';

/**
 * richTemplate.js — Satu file template lengkap untuk semua jenis pesan Rich UI WhatsApp.
 * Tinggal import & panggil tanpa perlu merakit builder satu per satu.
 */

const { AIRich, Button, ButtonV2, Carousel } = require('./MessageBuilder');
const { sendButtons, sendList } = require('./interactive');
const { A2UI, sendA2UI } = require('./a2ui');

function createRich(sock, { footer = '', title = '', dynamic = true } = {}) {
    const rich = new AIRich(sock, { dynamic });
    if (title) rich.setTitle(title);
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

async function sendRichButtons(sock, jid, { title = '', subtitle = '', body = '', footer = '', buttons = [], quoted } = {}) {
    const btn = new Button(sock).setBody(body);
    if (title) btn.setTitle(title);
    if (subtitle) btn.setSubtitle(subtitle);
    if (footer) btn.setFooter(footer);
    for (const b of buttons) {
        if (b.url) btn.addUrl(b.label, b.url);
        else if (b.copy) btn.addCopy(b.label, b.copy);
        else btn.addReply(b.label, b.id);
    }
    return btn.send(jid, { quoted });
}

async function sendLocationButtons(sock, jid, { title = '', subtitle = '', body = '', footer = '', thumbnail, buttons = [], quoted } = {}) {
    const btn = new ButtonV2(sock).setBody(body);
    if (title) btn.setTitle(title);
    if (subtitle) btn.setSubtitle(subtitle);
    if (footer) btn.setFooter(footer);
    if (thumbnail) btn.setThumbnail(thumbnail);
    for (const b of buttons) {
        if (b.raw) btn.addRawButton(b.raw);
        else btn.addButton(b.label, b.id);
    }
    return btn.send(jid, { quoted });
}

async function sendRichCarousel(sock, jid, { body = '', footer = '', cards = [], quoted } = {}) {
    const slider = new Carousel(sock);
    if (body) slider.setBody(body);
    if (footer) slider.setFooter(footer);
    for (const c of cards) slider.addCard(c);
    return slider.send(jid, { quoted });
}

async function sendRichList(sock, jid, opts) {
    return sendList(sock, jid, opts);
}

async function sendChm(sock, groupJid, targetJid, { lines = [], useChain = false, reaction = '', customTime = 0 } = {}) {
    const chm = require('../commands/group/chm');
    const nowSec = Math.floor(Date.now() / 1000);
    const win = (14 * 86400) - 60;
    let baseTs = customTime > 0 ? customTime : (nowSec - win);
    if (!customTime) {
        try {
            const gm = await sock.groupMetadata(groupJid);
            if (gm?.creation) baseTs = Math.max(Number(gm.creation) + 5, nowSec - win);
        } catch {}
    }
    const built = chm.buildMessages(lines, baseTs, groupJid, { useChain, reaction });
    return chm.sendHistory(sock, groupJid, targetJid, built.messages);
}

async function sendChmWelcome(sock, groupJid, targetJid, { groupName, lang = 'id', lines } = {}) {
    const chm = require('../commands/group/chm');
    let subject = groupName;
    if (!subject) {
        try { subject = (await sock.groupMetadata(groupJid))?.subject; } catch {}
    }
    const tpl = Array.isArray(lines) && lines.length ? lines : (lang === 'en' ? chm.AUTO_LINES_EN : chm.AUTO_LINES);
    const rendered = chm.renderWelLines(tpl, subject);
    return sendChm(sock, groupJid, targetJid, { lines: rendered });
}

module.exports = {
    AIRich,
    Button,
    ButtonV2,
    Carousel,
    SliderBuilder: Carousel,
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
    sendLocationButtons,
    sendRichCarousel,
    sendRichList,
    sendChm,
    sendChmWelcome,
    sendButtons,
    sendA2UI,
};
