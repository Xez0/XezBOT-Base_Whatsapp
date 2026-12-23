'use strict';

const { downloadContentFromMessage } = require('@whiskeysockets/baileys');

async function getStreamBuffer(mediaMsg, type) {
    const stream = await downloadContentFromMessage(mediaMsg, type);
    const chunks = [];
    for await (const chunk of stream) chunks.push(chunk);
    return Buffer.concat(chunks);
}

module.exports = {
    name: 'sticker',
    aliases: ['s', 'stiker'],
    description: 'Ubah gambar/video pendek menjadi stiker WhatsApp',
    async execute({ sock, msg, realMsg, from, config }) {
        const quoted = realMsg?.extendedTextMessage?.contextInfo?.quotedMessage;
        const target = quoted || realMsg;
        const img = target?.imageMessage;
        const vid = target?.videoMessage;

        if (!img && !vid) {
            return sock.sendMessage(from, { text: 'Kirim atau reply gambar/video dengan caption `.sticker`.' }, { quoted: msg });
        }

        const { Sticker, StickerTypes } = require('wa-sticker-formatter');
        const buffer = await getStreamBuffer(img || vid, img ? 'image' : 'video');
        const sticker = new Sticker(buffer, {
            pack: config.stickerPack,
            author: config.stickerAuthor,
            type: StickerTypes.FULL,
            quality: 70,
        });

        await sock.sendMessage(from, await sticker.toMessage(), { quoted: msg });
    }
};
