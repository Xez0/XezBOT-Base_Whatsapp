'use strict';

/**
 * FOABloksPrimitive.js — Typename Induk untuk Meta Bloks Declarative UI
 * Direktori: src/commands/Original/
 * Strict Case: .FOABloksPrimitive
 */

const { AIRich } = require('../../lib/MessageBuilder');

module.exports = {
    name: 'FOABloksPrimitive',
    aliases: [],
    description: 'Typename Induk: FOABloksPrimitive (Official Meta Bloks Declarative UI Engine)',
    ownerOnly: false,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'info' || sub === 'help' || sub === 'menu') {
            const menuText = [
                '*FOA BLOKS PRIMITIVE*',
                'Typename: `FOABloksPrimitive`',
                'Command Induk: `.FOABloksPrimitive`',
                '',
                'Deskripsi:',
                'Komponen payload antarmuka deklaratif Meta Bloks (Facebook Open Arts) untuk merender interaksi native tingkat lanjut pada WhatsApp client.',
                '',
                '*Daftar Sub-Command / Varian Anak:*',
                '• `.FOABloksPrimitive all` — Kirim seluruh variasi payload Meta Bloks',
                '• `.FOABloksPrimitive action` — Contoh Bloks dengan penangan aksi interaktif',
                '• `.FOABloksPrimitive noop` — Contoh Bloks deklaratif pasif'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '🧱', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText }, { quoted: msg });
        }

        try {
            await sock.sendMessage(from, { react: { text: '⚡', key: msg.key } }).catch(() => {});

            const rich = new AIRich(sock, { dynamic: false });
            rich.setFooter('FOABloksPrimitive • Meta Bloks UI');
            rich.addText('*Meta Bloks Declarative Payload:*\nKomponen antarmuka terkompilasi resmi Meta:');
            rich.addBloks({
                bk: {
                    action: {
                        core: {
                            Noop: {}
                        }
                    },
                    data: {
                        template_id: 'xez_foa_bloks_v1',
                        client_version: '2026.09'
                    }
                }
            });
            await rich.send(from, { quoted: msg });
        } catch (err) {
            console.error('[FOABloksPrimitive] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal mengirim: ${err.message}` }, { quoted: msg });
        }
    }
};

