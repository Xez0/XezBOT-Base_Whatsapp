'use strict';

const { XezRich } = require('../../lib/XezRich');

module.exports = {
    name: 'XezReminder',
    aliases: [],
    description: 'Custom Typename Reminder Primitive untuk kartu pengingat agenda jadwal — Unquoted',
    ownerOnly: true,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'help' || sub === 'info' || sub === 'menu') {
            const menuText = [
                '╭─「 *XEZ REMINDER COMPONENT* 」',
                '│',
                '│ *Section*   : `XezReminder`',
                '│ *Layout*    : `XezSingleLayout`',
                '│ *Primitive* : `XezReminder`',
                '│',
                '│ *Deskripsi:*',
                '│ Komponen kartu pengingat jadwal (Reminder) native Meta AI',
                '│ dengan nama agenda, waktu yang dijadwalkan, dan tautan aksi kalender.',
                '│',
                '│ *Format Penggunaan:*',
                '│ • `.XezReminder all` — Demonstrasi pengingat agenda resmi',
                '│ • `.XezReminder <Judul Agenda> | <Waktu>` — Pengingat kustom',
                '╰──────────────────────────────'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '⏰', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText });
        }

        try {
            await sock.sendMessage(from, { react: { text: '🔔', key: msg.key } }).catch(() => {});

            const rich = new XezRich(sock);

            if (args.join(' ').includes('|')) {
                const [title, time] = args.join(' ').split('|').map(s => s.trim());
                rich.addXezReminder({
                    title: title || 'Pengingat XezBot',
                    time: time || 'Besok, 09:00 WIB',
                    url: 'https://xezz.dev/calendar'
                });
            } else {
                const title = (sub === 'all' ? 'Jadwal Rilis Versi Produksi XezBot' : args.join(' ').trim());
                rich.addXezReminder({
                    title: title || 'Jadwal Agenda Rutin',
                    time: '15 September 2026, 20:00 WIB',
                    url: 'https://xezz.dev/calendar'
                });
            }

            await rich.send(from);
        } catch (err) {
            console.error('[XezReminder] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal merender XezReminder: ${err.message}` }).catch(() => {});
        }
    }
};
