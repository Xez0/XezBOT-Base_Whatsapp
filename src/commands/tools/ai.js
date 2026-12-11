'use strict';

const axios = require('axios');

module.exports = {
    name: 'ai',
    aliases: ['ask', 'gpt'],
    description: 'Tanya AI (menggunakan GEMINI_API_KEY di .env)',
    async execute({ sock, msg, from, args, config }) {
        const prompt = args.join(' ').trim();
        if (!prompt) {
            return sock.sendMessage(from, { text: 'Contoh: `.ai jelaskan apa itu REST API`' }, { quoted: msg });
        }
        if (!config.geminiApiKey) {
            return sock.sendMessage(from, { text: '`GEMINI_API_KEY` belum diisi di file `.env`.' }, { quoted: msg });
        }

        const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${config.geminiApiKey}`;
        const res = await axios.post(url, {
            contents: [{ parts: [{ text: prompt }] }],
        }, { timeout: 30000 });

        const reply = res.data?.candidates?.[0]?.content?.parts?.[0]?.text || 'Tidak ada respons dari AI.';
        await sock.sendMessage(from, { text: reply }, { quoted: msg });
    }
};
