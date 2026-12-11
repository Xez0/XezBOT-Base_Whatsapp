'use strict';

/**
 * XezMarkdownText.js — Command Kustom untuk Teks Markdown
 * Direktori: src/commands/Custom/
 * Typename Kustom:
 * • Section   : XezMarkdownText
 * • Layout    : XezSingleLayout
 * • Primitive : XezMarkdownText
 * 
 * Aturan:
 * 1. Tanpa quoted (langsung kirim ke room/chat).
 * 2. Full custom Typenames di seluruh 3 layer GraphQL (Section, Layout, Primitive).
 * 3. Self-documenting menu jika dipanggil tanpa argumen.
 * 4. Strict Case-Sensitivity (hanya .XezMarkdownText).
 */

const { XezRich } = require('../../lib/XezRich');

module.exports = {
    name: 'XezMarkdownText',
    aliases: [],
    description: 'Custom Typename Markdown Text dengan full custom typenames di seluruh layer — Unquoted',
    ownerOnly: true,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').trim();

        // 1. Menu Panduan jika dipanggil tanpa argumen
        if (!sub || sub === 'help' || sub === 'info' || sub === 'menu') {
            const menuText = [
                '╭─「 *XEZ MARKDOWN TEXT COMPONENT* 」',
                '│',
                '│ *Section*   : `XezMarkdownText`',
                '│ *Layout*    : `XezSingleLayout`',
                '│ *Primitive* : `XezMarkdownText`',
                '│',
                '│ *Deskripsi:*',
                '│ Komponen teks markdown kustom dari Xez Engine untuk',
                '│ merender format teks kaya (bold, italic, strikethrough, quote)',
                '│ dengan full custom Typename di seluruh layer GraphQL.',
                '│',
                '│ *Format Penggunaan:*',
                '│ • `.XezMarkdownText <teks markdown>`',
                '│',
                '│ *Contoh Praktis:*',
                '│ • `.XezMarkdownText *Teks Tebal* dan _Teks Miring_`',
                '│ • `.XezMarkdownText > Pesan kutipan khusus dari Xez Engine`',
                '╰──────────────────────────────'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '📌', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText }); // TANPA QUOTED
        }

        try {
            await sock.sendMessage(from, { react: { text: '⚡', key: msg.key } }).catch(() => {});

            const text = args.join(' ').trim();
            const rich = new XezRich(sock);
            rich.addXezText(text);

            // TANPA QUOTED & aman tanpa sendEdit yang membuat bubble blank
            await rich.send(from);

        } catch (err) {
            console.error('[XezMarkdownText] Error executing command:', err);
            await sock.sendMessage(from, { text: `❌ Gagal merender XezMarkdownText: ${err.message}` }).catch(() => {});
        }
    }
};
