'use strict';

/**
 * GenAIBotThinkingStatusPrimitive.js — Typename Induk untuk Shimmer Thinking Bubble
 * Direktori: src/commands/Original/
 * Strict Case: .GenAIBotThinkingStatusPrimitive
 */

const { AIRich } = require('../../lib/MessageBuilder');

module.exports = {
    name: 'GenAIBotThinkingStatusPrimitive',
    aliases: [],
    description: 'Typename Induk: GenAIBotThinkingStatusPrimitive (Official Meta AI Shimmer Thinking Status)',
    ownerOnly: false,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'info' || sub === 'help' || sub === 'menu') {
            const menuText = [
                '*GENAI BOT THINKING STATUS PRIMITIVE*',
                'Typename: `GenAIBotThinkingStatusPrimitive`',
                'Command Induk: `.GenAIBotThinkingStatusPrimitive`',
                '',
                'Deskripsi:',
                'Komponen animasi teks shimmer Meta AI native WhatsApp yang menandakan model sedang memproses penalaran atau menyusun jawaban.',
                '',
                '*Daftar Sub-Command / Varian Anak:*',
                '• `.GenAIBotThinkingStatusPrimitive demo` — Simulasi animasi berpikir 2.5s lalu edit ke jawaban',
                '• `.GenAIBotThinkingStatusPrimitive static` — Bubble thinking status statis',
                '• `.GenAIBotThinkingStatusPrimitive all` — Kirim seluruh variasi thinking',
                '• `.GenAIBotThinkingStatusPrimitive <pesan kustom>` — Judul status berpikir kustom'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '🧠', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText }, { quoted: msg });
        }

        try {
            await sock.sendMessage(from, { react: { text: '⏳', key: msg.key } }).catch(() => {});

            if (sub === 'demo' || sub === '-demo') {
                const rich = new AIRich(sock);
                rich.addThinking('Xez AI sedang menganalisis arsitektur WhatsApp...', { id: 'thinking_demo', inProgress: true });
                await rich.send(from, { quoted: msg });

                await new Promise(r => setTimeout(r, 2500));

                rich.addText('*Analisis Selesai:*\nStruktur `GenAIBotThinkingStatusPrimitive` berhasil diverifikasi tanpa kendala crash.');
                await rich.editMessage();
                return;
            }

            const title = (sub === 'static' || sub === 'all')
                ? 'Xez AI sedang memproses permintaan Anda...'
                : args.join(' ');

            const rich = new AIRich(sock, { dynamic: false });
            rich.addThinking(title, { inProgress: true });
            rich.setFooter('GenAIBotThinkingStatusPrimitive • Shimmer Thinking');
            await rich.send(from, { quoted: msg });
        } catch (err) {
            console.error('[GenAIBotThinkingStatusPrimitive] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal mengirim: ${err.message}` }, { quoted: msg });
        }
    }
};

