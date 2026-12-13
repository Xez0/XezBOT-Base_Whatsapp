'use strict';

const {
    WA_THEMES,
    resolveWaTheme,
    sendGroupChatTheme,
    checkGroupThemeAccess,
    saveGroupThemeState,
    buildPayloadFromSavedWallpaper
} = require('./tema');

module.exports = {
    name: 'bubblegc',
    aliases: ['setbubble', 'bubbletema', 'warnabubble'],
    description: 'Mengubah warna bubble chat grup (49 preset bawaan WhatsApp)',
    category: 'group',
    async execute({ sock, from, msg, args = [], usedPrefix = '.', isOwner = false, sender }) {
        const access = await checkGroupThemeAccess(sock, from, msg, isOwner, sender);
        if (!access) return;
        const { meta, reply } = access;

        const q = (Array.isArray(args) ? args.join(' ') : String(args || '')).trim();
        if (!q) {
            return reply(
                `💬 *GANTI WARNA BUBBLE GRUP*\n\n` +
                `• *Pakai Bubble:* \`${usedPrefix}bubblegc royal-blue\`\n` +
                `• *Daftar Bubble (49):* \`${usedPrefix}bubblegc list\`\n` +
                `• *Reset Bubble:* \`${usedPrefix}bubblegc reset\``
            );
        }

        if (/^(list|daftar|bubbles)$/i.test(q)) {
            const keys = Object.keys(WA_THEMES);
            return reply(
                `💬 *DAFTAR WARNA BUBBLE WA (${keys.length})*\n\n` +
                keys.map((k, i) => `${i + 1}. \`${k}\` (${WA_THEMES[k]})`).join('\n') +
                `\n\n_Contoh: \`${usedPrefix}bubblegc pink-tonal\`_`
            );
        }

        await sock.sendMessage(from, { react: { text: '⏳', key: msg.key } }).catch(() => {});

        try {
            let themePayload;
            let label = '';

            if (/^(reset|hapus|clear|limpar)$/i.test(q)) {
                themePayload = await buildPayloadFromSavedWallpaper(from, 'Default');
                saveGroupThemeState(from, { colorSchemeId: 'Default' });
                label = 'Reset ke bubble bawaan';
            } else {
                const waBubble = resolveWaTheme(q);
                if (!waBubble) {
                    await sock.sendMessage(from, { react: { text: '❌', key: msg.key } }).catch(() => {});
                    return reply(`❌ Bubble "${q}" tidak ditemukan. Ketik \`${usedPrefix}bubblegc list\` untuk melihat daftar.`);
                }
                themePayload = await buildPayloadFromSavedWallpaper(from, waBubble);
                saveGroupThemeState(from, { colorSchemeId: waBubble });
                label = `Bubble ${waBubble}`;
            }

            await sendGroupChatTheme(sock, from, meta, themePayload);
            await sock.sendMessage(from, { react: { text: '✅', key: msg.key } }).catch(() => {});
            return reply(`✅ Berhasil mengubah warna bubble grup!\n💬 *Bubble:* ${label}`);
        } catch (err) {
            await sock.sendMessage(from, { react: { text: '❌', key: msg.key } }).catch(() => {});
            return reply(`❌ Gagal mengubah bubble grup:\n${err.message}`);
        }
    }
};

