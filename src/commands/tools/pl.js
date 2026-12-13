/**
 * .pl (Photo Live / MOTION_PHOTO)
 *
 * Mengirim Live Photo WhatsApp: pasangan parent imageMessage (pairedMediaType 5)
 * + child videoMessage root (pairedMediaType 6) dengan messageAssociation
 * MOTION_PHOTO (12) yang menunjuk ke key parent.
 *
 * Usage: .pl <url_foto> <url_video>
 */

'use strict';

const {
    prepareWAMessageMedia,
    generateWAMessageFromContent
} = require('@whiskeysockets/baileys');

module.exports = {
    name: 'pl',
    ownerOnly: true,
    description: 'Kirim Live Photo (MOTION_PHOTO): .pl <url_foto> <url_video>',
    async execute({ sock, from, msg, args = [], usedPrefix = '.' }) {
        const isHelp = !args || args.length === 0 || (Array.isArray(args) ? args : [args]).some(a => ['-h', '--help', 'help', '-?'].includes(String(a).toLowerCase()));

        const helpText = `*Live Photo / Motion Photo (${usedPrefix}pl)*

*Penggunaan:*
• Mengirim Live Photo WhatsApp (foto bergerak saat dibuka/ditekan) dengan menggabungkan link Foto Cover dan Video Gerak.
• Format:
  - \`${usedPrefix}pl <url_foto> <url_video>\`

*Contoh:*
• \`${usedPrefix}pl https://x0.at/cover.jpg https://x0.at/video.mp4\``;

        if (isHelp) {
            await sock.sendMessage(from, { text: helpText }, { quoted: msg });
            return;
        }

        try {
            const urls = (args || []).filter((a) => /^https?:\/\/\S+$/i.test(a));
            const imageUrl = urls[0];
            const videoUrl = urls[1];

            if (!imageUrl || !videoUrl) {
                await sock.sendMessage(from, {
                    text: `❌ *Format Salah!*\n\nKamu harus menyertakan 2 URL (link foto dan link video).\n\n*Contoh:*\n\`${usedPrefix}pl <url_foto> <url_video>\`\n\nKetik \`${usedPrefix}pl\` tanpa argumen untuk melihat panduan lengkap.`
                }, { quoted: msg });
                return;
            }

            await sock.sendMessage(from, { react: { text: '⏳', key: msg.key } }).catch(() => {});

            const image = await prepareWAMessageMedia(
                { image: { url: imageUrl } },
                { upload: sock.waUploadToServer }
            );
            const video = await prepareWAMessageMedia(
                { video: { url: videoUrl } },
                { upload: sock.waUploadToServer }
            );

            if (!image?.imageMessage || !video?.videoMessage) {
                throw new Error('gagal menyiapkan media (upload/unduh gagal)');
            }

            const msgOut = generateWAMessageFromContent(
                from,
                {
                    imageMessage: {
                        ...image.imageMessage,
                        contextInfo: {
                            pairedMediaType: 5,
                            statusSourceType: 0
                        }
                    }
                },
                {}
            );

            await sock.relayMessage(from, msgOut.message, {
                messageId: msgOut.key.id
            });

            await new Promise((r) => setTimeout(r, 250));

            await sock.relayMessage(
                from,
                {
                    videoMessage: {
                        ...video.videoMessage,
                        contextInfo: {
                            pairedMediaType: 6,
                            statusSourceType: 0
                        }
                    },
                    messageContextInfo: {
                        messageAssociation: {
                            associationType: 12,
                            parentMessageKey: msgOut.key
                        }
                    }
                },
                {}
            );

            await sock.sendMessage(from, { react: { text: '📸', key: msg.key } }).catch(() => {});
        } catch (e) {
            await sock.sendMessage(from, { text: '❌ Gagal .pl: ' + (e?.message || e) }, { quoted: msg }).catch(() => {});
            await sock.sendMessage(from, { react: { text: '❌', key: msg.key } }).catch(() => {});
        }
    }
};

