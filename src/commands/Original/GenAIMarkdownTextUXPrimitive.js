'use strict';

/**
 * GenAIMarkdownTextUXPrimitive.js — Typename Induk untuk Rich Markdown Text UX
 * Direktori: src/commands/Original/
 * Strict Case: .GenAIMarkdownTextUXPrimitive
 */

const { AIRich } = require('../../lib/MessageBuilder');

module.exports = {
    name: 'GenAIMarkdownTextUXPrimitive',
    aliases: [],
    description: 'Typename Induk: GenAIMarkdownTextUXPrimitive (Official Meta AI Structured Markdown UX)',
    ownerOnly: false,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();
        const customArgs = args.slice(1).join(' ').trim();

        if (!sub || sub === 'info' || sub === 'help' || sub === 'menu') {
            const menuText = [
                '*GENAI MARKDOWN TEXT UX PRIMITIVE*',
                'Typename: `GenAIMarkdownTextUXPrimitive`',
                'Command Induk: `.GenAIMarkdownTextUXPrimitive`',
                '',
                'Deskripsi:',
                'Komponen teks kaya terstruktur Meta AI WhatsApp yang mendukung formatting tebal, miring, kutipan, daftar poin, tautan inline, dan formula LaTeX.',
                '',
                '*Daftar Sub-Command / Varian Anak:*',
                '• `.GenAIMarkdownTextUXPrimitive all` — Kirim seluruh variasi markdown terstruktur',
                '• `.GenAIMarkdownTextUXPrimitive bold` — Contoh formatting tebal, miring & coret',
                '• `.GenAIMarkdownTextUXPrimitive quote` — Contoh blockquote / kutipan teks',
                '• `.GenAIMarkdownTextUXPrimitive list` — Contoh daftar berpoin dan bernomor',
                '• `.GenAIMarkdownTextUXPrimitive links` — Contoh teks dengan tautan inline [teks](url)',
                '• `.GenAIMarkdownTextUXPrimitive math` — Contoh formula matematika & LaTeX',
                '• `.GenAIMarkdownTextUXPrimitive custom [teks]` — Render teks kustom via Markdown UX'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '📝', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText }, { quoted: msg });
        }

        try {
            await sock.sendMessage(from, { react: { text: '✨', key: msg.key } }).catch(() => {});

            if (sub === 'all') {
                const rich = new AIRich(sock, { dynamic: false });
                rich.setFooter('Typename: GenAIMarkdownTextUXPrimitive • All Variants');
                rich.addText('# GenAI Markdown Showcase\nPengujian seluruh fitur formatting teks Meta AI.');
                rich.addText('*Tebal*, _Miring_, ~Coret~, dan `Monospace`.');
                rich.addText('> Ini adalah blockquote kutipan teks resmi dari Meta AI.');
                rich.addText('Daftar Fitur:\n- Resolusi Entity Otomatis\n- Dukungan Hyperlink Tersemat\n- Rendering Native WhatsApp Client');
                rich.addText('Tautan resmi: Kunjungi [Xez Official](https://xezz.dev) untuk dokumentasi.');
                rich.addText('Persamaan Fisika: $E = mc^2$ dan $\\int_{0}^{\\infty} e^{-x^2} dx = \\frac{\\sqrt{\\pi}}{2}$');
                await rich.send(from, { quoted: msg });
            } else if (sub === 'bold') {
                const rich = new AIRich(sock, { dynamic: false });
                rich.setFooter('GenAIMarkdownTextUXPrimitive • Bold & Styles');
                rich.addText('*Format Teks Khusus:*\n\n*Teks Tebal (Bold)*\n_Teks Miring (Italic)_\n~Teks Dicoret (Strikethrough)~\n`Kode Segaris (Inline Monospace)`');
                await rich.send(from, { quoted: msg });
            } else if (sub === 'quote') {
                const rich = new AIRich(sock, { dynamic: false });
                rich.setFooter('GenAIMarkdownTextUXPrimitive • Blockquote');
                rich.addText('> "Kecerdasan buatan bukan hanya tentang algoritma, melainkan tentang bagaimana informasi disajikan secara elegan kepada manusia."\n\n— Meta AI Architecture');
                await rich.send(from, { quoted: msg });
            } else if (sub === 'list') {
                const rich = new AIRich(sock, { dynamic: false });
                rich.setFooter('GenAIMarkdownTextUXPrimitive • List');
                rich.addText('*Daftar Poin Bertingkat:*\n• Sub-item A: Inisialisasi Sesi Baileys\n• Sub-item B: Resolusi Signal Key Pairwise\n• Sub-item C: Enkripsi Stanza Multi-Batch');
                await rich.send(from, { quoted: msg });
            } else if (sub === 'links') {
                const rich = new AIRich(sock, { dynamic: false });
                rich.setFooter('GenAIMarkdownTextUXPrimitive • Hyperlink');
                rich.addText('Akses portal pengembang di [Xez Developer Portal](https://xezz.dev) atau tinjau repositori di [GitHub Repository](https://github.com/Xez0/xezbot).');
                await rich.send(from, { quoted: msg });
            } else if (sub === 'math') {
                const rich = new AIRich(sock, { dynamic: false });
                rich.setFooter('GenAIMarkdownTextUXPrimitive • LaTeX Math');
                rich.addText('*Formula Matematika Terstruktur:*\n$$\\sum_{n=1}^{\\infty} \\frac{1}{n^2} = \\frac{\\pi^2}{6}$$\n\n$$\\nabla \\times \\mathbf{B} = \\frac{1}{c} \\frac{\\partial \\mathbf{E}}{\\partial t} + \\frac{4\\pi}{c} \\mathbf{J}$$');
                await rich.send(from, { quoted: msg });
            } else if (sub === 'custom') {
                const rich = new AIRich(sock, { dynamic: false });
                rich.setFooter('GenAIMarkdownTextUXPrimitive • Custom Text');
                rich.addText(customArgs || 'Pesan kustom default GenAIMarkdownTextUXPrimitive.');
                await rich.send(from, { quoted: msg });
            } else {
                // Default fallback: kirim pesan markdown standar
                const rich = new AIRich(sock, { dynamic: false });
                rich.setFooter('GenAIMarkdownTextUXPrimitive • Default Sample');
                rich.addText(`*Pesan Markdown Meta AI*\n\nSub-command: \`${sub}\`\nKomponen: \`GenAIMarkdownTextUXPrimitive\`\nStatus: Berhasil dirender via native engine.`);
                await rich.send(from, { quoted: msg });
            }
        } catch (err) {
            console.error('[GenAIMarkdownTextUXPrimitive] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal mengirim: ${err.message}` }, { quoted: msg });
        }
    }
};

