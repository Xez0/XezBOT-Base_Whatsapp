'use strict';

const { XezRich } = require('../../lib/XezRich');

module.exports = {
    name: 'XezCompactEntity',
    aliases: [],
    description: 'Custom Typename Compact Entity Primitive untuk kartu profil, grup & acara resmi — Unquoted',
    ownerOnly: true,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'help' || sub === 'info' || sub === 'menu') {
            const menuText = [
                '╭─「 *XEZ COMPACT ENTITY COMPONENT* 」',
                '│',
                '│ *Section*   : `XezCompactEntity`',
                '│ *Layout*    : `XezSingleLayout`',
                '│ *Primitive* : `XezCompactEntity`',
                '│',
                '│ *Deskripsi:*',
                '│ Komponen kartu ringkas entitas profil, komunitas grup, dan acara resmi',
                '│ dengan lencana verifikasi, thumbnail, dan tombol interaksi langsung.',
                '│',
                '│ *Format Penggunaan:*',
                '│ • `.XezCompactEntity all` — Demonstrasi kartu profil terverifikasi',
                '│ • `.XezCompactEntity group` — Kartu entitas komunitas grup resmi',
                '│ • `.XezCompactEntity event` — Kartu agenda acara kalender',
                '│ • `.XezCompactEntity <Judul> | <Subtitle> | <Deskripsi>` — Kartu kustom',
                '╰──────────────────────────────'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '💳', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText });
        }

        try {
            await sock.sendMessage(from, { react: { text: '✨', key: msg.key } }).catch(() => {});

            const rich = new XezRich(sock);

            if (sub === 'group') {
                rich.addXezCompactEntity({
                    title: 'Xez Developer Community',
                    subtitle: 'Grup Diskusi Protokol WhatsApp',
                    secondary_subtitle: 'Komunitas resmi arsitektur bot & decompiler',
                    type: 'GROUP',
                    action: 'JOIN',
                    verified: true,
                    url: 'https://xezz.dev/community'
                });
            } else if (sub === 'event') {
                rich.addXezCompactEntity({
                    title: 'Xez Keynote Release 2026',
                    subtitle: 'Peluncuran Arsitektur sBPR & Custom Typename',
                    secondary_subtitle: '15 Sep 2026 • 20:00 WIB • Agenda Resmi',
                    type: 'CALENDAR_EVENT',
                    action: 'JOIN',
                    verified: true,
                    url: 'https://xezz.dev/event'
                });
            } else if (args.join(' ').includes('|')) {
                const [title, subtitle, desc] = args.join(' ').split('|').map(s => s.trim());
                rich.addXezCompactEntity({
                    title: title || 'Xez Entity',
                    subtitle: subtitle || 'Official Entity',
                    secondary_subtitle: desc || 'Custom Entity via XezRich',
                    type: 'PAGE',
                    action: 'FOLLOW',
                    verified: true,
                    url: 'https://xezz.dev'
                });
            } else {
                rich.addXezCompactEntity({
                    title: 'Xez Official',
                    subtitle: 'Meta Family of Apps Verified Partner',
                    secondary_subtitle: 'Platform bot WhatsApp dengan kustomisasi protocol native',
                    type: 'PAGE',
                    action: 'FOLLOW',
                    verified: true,
                    url: 'https://xezz.dev'
                });
            }

            await rich.send(from);
        } catch (err) {
            console.error('[XezCompactEntity] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal merender XezCompactEntity: ${err.message}` }).catch(() => {});
        }
    }
};
