'use strict';

const { XezRich } = require('../../lib/XezRich');

module.exports = {
    name: 'XezFileLink',
    aliases: [],
    description: 'Custom Typename File Link Primitive untuk kartu lampiran berkas dokumen — Unquoted',
    ownerOnly: true,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'help' || sub === 'info' || sub === 'menu') {
            const menuText = [
                '╭─「 *XEZ FILE LINK COMPONENT* 」',
                '│',
                '│ *Section*   : `XezFileLink`',
                '│ *Layout*    : `XezSingleLayout`',
                '│ *Primitive* : `XezFileLink`',
                '│',
                '│ *Deskripsi:*',
                '│ Komponen kartu pratinjau berkas dokumen (PDF, ZIP, DOCX) native Meta AI',
                '│ dengan ukuran berkas, tipe ekstensi, dan tombol unduh langsung.',
                '│',
                '│ *Format Penggunaan:*',
                '│ • `.XezFileLink all` — Demonstrasi kartu berkas dokumen resmi',
                '│ • `.XezFileLink pdf` — Berkas Dokumen Spesifikasi PDF',
                '│ • `.XezFileLink zip` — Berkas Arsip Kode Sumber ZIP',
                '│ • `.XezFileLink <NamaFile> | <Ukuran>` — Berkas kustom',
                '╰──────────────────────────────'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '📁', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText });
        }

        try {
            await sock.sendMessage(from, { react: { text: '📄', key: msg.key } }).catch(() => {});

            const rich = new XezRich(sock);

            if (sub === 'zip') {
                rich.addXezFileLink({
                    filename: 'XezBot_CustomTypename_Bundle.zip',
                    size: '14.8 MB',
                    type: 'ZIP',
                    url: 'https://xezz.dev/downloads/bundle.zip'
                });
            } else if (args.join(' ').includes('|')) {
                const [filename, size] = args.join(' ').split('|').map(s => s.trim());
                rich.addXezFileLink({
                    filename: filename || 'Dokumen.pdf',
                    size: size || '1.2 MB',
                    type: 'PDF',
                    url: 'https://xezz.dev/docs'
                });
            } else {
                rich.addXezFileLink({
                    filename: 'Spesifikasi_Protokol_XezRich_2026.pdf',
                    size: '3.4 MB',
                    type: 'PDF',
                    url: 'https://xezz.dev/docs/spec.pdf'
                });
            }

            await rich.send(from);
        } catch (err) {
            console.error('[XezFileLink] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal merender XezFileLink: ${err.message}` }).catch(() => {});
        }
    }
};
