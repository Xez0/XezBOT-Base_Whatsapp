'use strict';

/**
 * XezCode.js — Command Kustom untuk Blok Kode (Code Snippet)
 * Direktori: src/commands/Custom/
 * Typename Kustom:
 * • Section   : XezCode
 * • Layout    : XezSingleLayout
 * • Primitive : XezCode
 * 
 * Aturan:
 * 1. Tanpa quoted (langsung kirim ke room/chat).
 * 2. Full custom Typenames di seluruh 3 layer GraphQL (Section, Layout, Primitive).
 * 3. Self-documenting menu jika dipanggil tanpa argumen.
 * 4. Strict Case-Sensitivity (hanya .XezCode).
 */

const { XezRich } = require('../../lib/XezRich');

const KNOWN_LANGS = new Set([
    'js', 'javascript', 'ts', 'typescript', 'py', 'python',
    'json', 'html', 'css', 'bash', 'sh', 'cpp', 'c', 'go',
    'rust', 'php', 'sql', 'java', 'kotlin', 'swift'
]);

module.exports = {
    name: 'XezCode',
    aliases: [],
    description: 'Custom Typename Code Block dengan full custom typenames di seluruh layer — Unquoted',
    ownerOnly: true,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').trim();

        // 1. Menu Panduan jika dipanggil tanpa argumen
        if (!sub || sub === 'help' || sub === 'info' || sub === 'menu') {
            const menuText = [
                '╭─「 *XEZ CODE COMPONENT* 」',
                '│',
                '│ *Section*   : `XezCode`',
                '│ *Layout*    : `XezSingleLayout`',
                '│ *Primitive* : `XezCode`',
                '│',
                '│ *Deskripsi:*',
                '│ Komponen blok kode sintaks kustom dari Xez Engine untuk',
                '│ menampilkan syntax highlighting native WhatsApp',
                '│ dengan full custom Typename di seluruh layer GraphQL.',
                '│',
                '│ *Format Penggunaan:*',
                '│ • `.XezCode <bahasa> <kode>`',
                '│ • `.XezCode <kode>` (Default: javascript)',
                '│',
                '│ *Contoh Praktis:*',
                '│ • `.XezCode js console.log("Hello Xez!");`',
                '│ • `.XezCode python print("Hello from Python")`',
                '╰──────────────────────────────'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '📌', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText }); // TANPA QUOTED
        }

        try {
            await sock.sendMessage(from, { react: { text: '⚡', key: msg.key } }).catch(() => {});

            let lang = 'javascript';
            let code = '';

            const firstWord = (args[0] || '').toLowerCase();
            if (KNOWN_LANGS.has(firstWord)) {
                lang = firstWord;
                code = args.slice(1).join(' ').trim();
            } else {
                code = args.join(' ').trim();
            }

            if (!code) code = '// Empty code snippet';

            const rich = new XezRich(sock);
            rich.addXezCode(lang, code);

            // TANPA QUOTED & aman tanpa sendEdit yang membuat bubble blank
            await rich.send(from);

        } catch (err) {
            console.error('[XezCode] Error executing command:', err);
            await sock.sendMessage(from, { text: `❌ Gagal merender XezCode: ${err.message}` }).catch(() => {});
        }
    }
};
