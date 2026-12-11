'use strict';

const { A2UI, sendA2UI } = require('../../lib/a2ui');

/**
 * .a2u — uji render A2UI widget (bloksWidget).
 * Based on FgsiDev's proven approach with additionalNodes biz tag.
 */
module.exports = {
	name: 'a2u',
	aliases: ['a2ui', 'widget'],
	description: '.a2u — uji widget A2UI',
	ownerOnly: true,
	async execute({ sock, from, msg, args }) {
		try {
			const custom = (args || []).join(' ').trim() || 'XezBOT Widget';

			const ui = new A2UI();
			const title = ui.text(custom, { id: 'title', variant: 'h2' });
			const body = ui.text('Widget A2UI tampil = render bloksWidget berfungsi.', { id: 'body', variant: 'body' });
			const divider = ui.divider({ id: 'div1' });
			const btnText = ui.text('Tes Interaksi', { id: 'btn_text', variant: 'body' });
			const btn = ui.button(btnText, {
				id: 'btn',
				variant: 'primary',
				action: { event: { name: 'a2u_test', context: { source: 'xezbot' } } },
			});

			ui.root([title, body, divider, btn]);

			await sendA2UI(sock, from, {
				a2ui: ui,
				bodyText: 'XezBOT A2UI',
				footer: '• XezBOT',
				quoted: msg,
			});

			await sock.sendMessage(from, { react: { text: '✅', key: msg.key } });
			console.log('[A2U] widget terkirim ke', from);
		} catch (err) {
			console.error('[A2U] Error:', err);
			await sock.sendMessage(from, { text: `❌ Gagal: ${err.message}` }, { quoted: msg }).catch(() => {});
		}
	},
};

