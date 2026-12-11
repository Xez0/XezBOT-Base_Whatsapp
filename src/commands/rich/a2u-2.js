'use strict';

const { A2UI, sendA2UI } = require('../../lib/a2ui');

/**
 * .a2u-2 — demo A2UI listCard (catalog-style list).
 * Menggunakan path listCard yang berbeda dari widget biasa.
 */
module.exports = {
	name: 'a2u-2',
	aliases: ['a2u2'],
	description: '.a2u-2 — demo A2UI listCard (catalog)',
	ownerOnly: true,
	async execute({ sock, from, msg, args }) {
		try {
			const ui = new A2UI();
			ui.listCard({
				title: 'XezBOT Menu',
				fallbackText: 'XezBOT Menu — listCard A2UI',
				items: [
					{ title: 'Dino Runner', price: 'Gratis' },
					{ title: 'Doom FPS', price: 'Gratis' },
					{ title: 'Matrix Rain', price: 'Gratis' },
					{ title: 'Artillery War', price: 'Gratis' },
				],
			});

			await sendA2UI(sock, from, {
				a2ui: ui,
				bodyText: 'XezBOT A2UI ListCard',
				footer: '• XezBOT',
				quoted: msg,
			});

			await sock.sendMessage(from, { react: { text: '✅', key: msg.key } });
			console.log('[A2U-2] listCard terkirim ke', from);
		} catch (err) {
			console.error('[A2U-2] Error:', err);
			await sock.sendMessage(from, { text: `❌ Gagal: ${err.message}` }, { quoted: msg }).catch(() => {});
		}
	},
};

