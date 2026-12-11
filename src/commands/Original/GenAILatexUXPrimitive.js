'use strict';

/**
 * GenAILatexUXPrimitive.js — Typename Induk untuk Formula Matematika LaTeX
 * Direktori: src/commands/Original/
 * Strict Case: .GenAILatexUXPrimitive
 */

const latexCommand = require('../rich/latex');

module.exports = {
    name: 'GenAILatexUXPrimitive',
    aliases: [],
    description: 'Typename Induk: GenAILatexUXPrimitive (Official Meta AI LaTeX Mathematical Formula Rendering)',
    ownerOnly: false,

    async execute(ctx) {
        const { sock, from, msg, args = [] } = ctx;
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'info' || sub === 'help' || sub === 'menu') {
            const menuText = [
                '*GENAI LATEX UX PRIMITIVE*',
                'Typename: `GenAILatexUXPrimitive`',
                'Command Induk: `.GenAILatexUXPrimitive`',
                '',
                'Deskripsi:',
                'Komponen penataan dan rendering formula matematika serta ekspresi ilmiah LaTeX resmi Meta AI WhatsApp.',
                '',
                '*Daftar Sub-Command / Varian Anak:*',
                '• `.GenAILatexUXPrimitive all` — Kirim 3 variasi formula matematika populer',
                '• `.GenAILatexUXPrimitive einstein` — Formula kesetaraan massa-energi E=mc^2',
                '• `.GenAILatexUXPrimitive quadratic` — Rumus kuadratik ABC',
                '• `.GenAILatexUXPrimitive <rumus>` — Render ekspresi LaTeX kustom'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '📐', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText }, { quoted: msg });
        }

        if (sub === 'all') {
            const formulas = ['E = mc^2', 'x = \\frac{-b \\pm \\sqrt{b^2-4ac}}{2a}', 'e^{i\\pi} + 1 = 0'];
            for (const f of formulas) {
                await latexCommand.execute({ sock, from, msg, args: [f] });
                await new Promise(r => setTimeout(r, 1200));
            }
            return;
        }

        if (sub === 'einstein') return await latexCommand.execute({ sock, from, msg, args: ['E = mc^2'] });
        if (sub === 'quadratic') return await latexCommand.execute({ sock, from, msg, args: ['x = \\frac{-b \\pm \\sqrt{b^2-4ac}}{2a}'] });

        return await latexCommand.execute(ctx);
    }
};

