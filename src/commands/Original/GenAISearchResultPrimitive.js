'use strict';

/**
 * GenAISearchResultPrimitive.js — Typename Induk untuk Search Result & Citation Card
 * Direktori: src/commands/Original/
 * Strict Case: .GenAISearchResultPrimitive
 */

const { AIRich } = require('../../lib/MessageBuilder');

module.exports = {
    name: 'GenAISearchResultPrimitive',
    aliases: [],
    description: 'Typename Induk: GenAISearchResultPrimitive (Official Meta AI Search Results & Citations)',
    ownerOnly: false,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'info' || sub === 'help' || sub === 'menu') {
            const menuText = [
                '*GENAI SEARCH RESULT PRIMITIVE*',
                'Typename: `GenAISearchResultPrimitive`',
                'Command Induk: `.GenAISearchResultPrimitive`',
                '',
                'Deskripsi:',
                'Komponen sitasi dan hasil pencarian web resmi Meta AI WhatsApp dengan ikon favicon, nama domain sumber, cuplikan ringkasan (snippet), dan hyperlink terverifikasi.',
                '',
                '*Daftar Sub-Command / Varian Anak:*',
                '• `.GenAISearchResultPrimitive all` — Kirim seluruh variasi kartu hasil pencarian',
                '• `.GenAISearchResultPrimitive web` — Hasil pencarian web portal resmi',
                '• `.GenAISearchResultPrimitive news` — Kutipan sitasi berita terkini',
                '• `.GenAISearchResultPrimitive citation` — Referensi sitasi riset teknis'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '🔍', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText }, { quoted: msg });
        }

        try {
            await sock.sendMessage(from, { react: { text: '🌐', key: msg.key } }).catch(() => {});

            if (sub === 'all' || sub === 'web') {
                const rich = new AIRich(sock, { dynamic: false });
                rich.setFooter('GenAISearchResultPrimitive • Web Search Citations');
                rich.addText('*Hasil Pencarian Meta AI:*\nDitemukan beberapa sumber rujukan terverifikasi terkait arsitektur XezBot:');
                rich.addSearch([
                    {
                        title: 'Xez Official Developer Portal',
                        source_name: 'xezz.dev',
                        source_url: 'https://xezz.dev',
                        snippet: 'Pusat dokumentasi resmi, arsitektur protokol WhatsApp, dan arsip visual Columbina.',
                        favicon: { url: 'https://i.ibb.co.com/LznHDrkh/Columbina.jpg' }
                    },
                    {
                        title: 'Baileys Multi-Device Core Library',
                        source_name: 'github.com',
                        source_url: 'https://github.com/WhiskeySockets/Baileys',
                        snippet: 'TypeScript/JavaScript WhatsApp Web API library dengan dukungan enkripsi Signal Protocol.',
                        favicon: { url: 'https://github.githubassets.com/favicons/favicon.png' }
                    }
                ]);
                await rich.send(from, { quoted: msg });
            } else if (sub === 'news') {
                const rich = new AIRich(sock, { dynamic: false });
                rich.setFooter('GenAISearchResultPrimitive • News Citation');
                rich.addText('*Sitasi Berita Terkini Meta AI:*');
                rich.addSearch([
                    {
                        title: 'Update Protokol WhatsApp & Anti-CRM Hardening 2026',
                        source_name: 'tech-news.id',
                        source_url: 'https://xezz.dev/news/anticrm',
                        snippet: 'Pembaruan arsitektur privasi Baileys dengan teknik Sender-Key Decoy Injection.',
                        favicon: { url: 'https://i.ibb.co.com/LznHDrkh/Columbina.jpg' }
                    }
                ]);
                await rich.send(from, { quoted: msg });
            } else {
                const rich = new AIRich(sock, { dynamic: false });
                rich.setFooter('GenAISearchResultPrimitive • Research Citation');
                rich.addText('*Sitasi Referensi Penelitian Teknis:*');
                rich.addSearch([
                    {
                        title: 'Signal Protocol Pairwise Encryption Specification',
                        source_name: 'signal.org',
                        source_url: 'https://signal.org/docs/',
                        snippet: 'Double Ratchet Algorithm, Axolotl Key Exchange, dan Multi-Device Whispers.',
                        favicon: { url: 'https://signal.org/assets/header/logo-f8231.png' }
                    }
                ]);
                await rich.send(from, { quoted: msg });
            }
        } catch (err) {
            console.error('[GenAISearchResultPrimitive] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal mengirim: ${err.message}` }, { quoted: msg });
        }
    }
};

