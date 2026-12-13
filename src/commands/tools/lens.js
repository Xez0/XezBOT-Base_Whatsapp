const { downloadMediaMessage } = require('@whiskeysockets/baileys');
const axios = require('axios');
const { sendButtons } = require('../../lib/interactive');
const { scrapeGoogleLens } = require('../../lib/lensScraper');

/**
 * Escapes WhatsApp markdown formatting characters to prevent nested/mismatched formatting.
 * 
 * @param {string} str The string to clean
 * @returns {string}
 */
function cleanWhatsappMarkdown(str) {
    if (!str) return '';
    return str
        .replace(/\*/g, '')
        .replace(/_/g, '')
        .replace(/~/g, '')
        .replace(/`/g, '')
        .trim();
}

module.exports = {
    name: 'lens',
    description: 'Cari gambar menggunakan Google Lens',
    async execute({ sock, from, msg, usedPrefix, config, args }) {
        const quotedMsg = msg.message?.extendedTextMessage?.contextInfo?.quotedMessage;
        const imageMessage = msg.message?.imageMessage || quotedMsg?.imageMessage;
        
        if (!imageMessage) {
            await sock.sendMessage(from, {
                text: `> ​​📸 _Kirim/reply gambar dengan caption_ \`${usedPrefix}lens\` _untuk mencari menggunakan Google Lens._`
            });
            return;
        }

        const queryText = args && args.length > 0 ? args.join(' ') : '';

        try {
            // Set reaction loading
            await sock.sendMessage(from, { react: { text: "⏳", key: msg.key } });

            // Download image buffer
            const mediaMsg = imageMessage === msg.message?.imageMessage ? msg : { key: msg.key, message: { imageMessage: quotedMsg.imageMessage } };
            const buffer = await downloadMediaMessage(mediaMsg, 'buffer', {});

            if (!buffer || buffer.length < 100) {
                await sock.sendMessage(from, { react: { text: "❌", key: msg.key } });
                await sock.sendMessage(from, { text: '> ❌ *G A G A L*\n> \u200B\u200B_Gagal mengunduh gambar._' });
                return;
            }

            // 1. Upload to ImgBB
            const apiKey = process.env.IMGBB_API_KEY || '';
            if (!apiKey) {
                throw new Error('IMGBB_API_KEY belum diisi di file .env.');
            }
            console.log('[Lens] Uploading image to ImgBB...');
            const params = new URLSearchParams();
            params.append('image', buffer.toString('base64'));
            params.append('expiration', '300');

            const imgbbRes = await axios.post(`https://api.imgbb.com/1/upload?key=${apiKey}`, params);
            if (!imgbbRes.data || !imgbbRes.data.success || !imgbbRes.data.data?.url) {
                throw new Error('Gagal mengunggah gambar ke ImgBB.');
            }

            const imageUrl = imgbbRes.data.data.url;
            console.log('[Lens] ImgBB URL:', imageUrl);

            // 2. Perform Visual Search using SerpAPI Google Lens
            console.log('[Lens] Starting Google Lens search via SerpAPI...');
            let scrapeResult;
            try {
                scrapeResult = await scrapeGoogleLens(imageUrl, queryText);
            } catch (scrapeErr) {
                console.error('[Lens] Scrape error:', scrapeErr);
                throw scrapeErr;
            }

            const matches = scrapeResult.matches || [];
            const aiOverview = scrapeResult.aiOverview || null;

            // 3. Format AI Overview (clean & concise, no sources)
            let aiOverviewText = '';
            if (aiOverview) {
                aiOverviewText += `💡 *Ringkasan AI*\n\n`;
                const cleanIntro = cleanWhatsappMarkdown(aiOverview.intro);
                if (cleanIntro) {
                    aiOverviewText += `${cleanIntro}\n`;
                }
                if (aiOverview.bullets && aiOverview.bullets.length > 0) {
                    const cleanBullets = aiOverview.bullets
                        .map(b => cleanWhatsappMarkdown(b))
                        .filter(b => b.length > 0);
                    
                    if (cleanBullets.length > 0) {
                        if (cleanIntro) aiOverviewText += `\n`;
                        aiOverviewText += cleanBullets.map(bullet => `• ${bullet}`).join('\n');
                        aiOverviewText += `\n`;
                    }
                }
                aiOverviewText += `\n━━━━━━━━━━━━━━━━━━━━━━━━━\n\n`;
            }

            // 4. Format ALL visual matches (full results from API)
            const { initBaileys } = require('../../lib/baileys');
            const baileysPro = await initBaileys();
            const { generateLinkContent } = baileysPro;

            const linksArray = [];
            const citationsArray = [];
            let visualResultsText = '';

            if (matches && matches.length > 0) {
                if (generateLinkContent) {
                    visualResultsText = matches.map((item, i) => {
                        const cleanTitle = cleanWhatsappMarkdown(item.title);
                        const cleanSource = cleanWhatsappMarkdown(item.source);
                        const sourceText = cleanSource ? ` — _${cleanSource}_` : '';
                        
                        const linkIndex = linksArray.length;
                        linksArray.push(item.link);
                        citationsArray.push({
                            sourceTitle: cleanTitle || cleanSource || 'Hasil Lens',
                            citationNumber: linkIndex + 1
                        });
                        
                        return `${i + 1}. *${cleanTitle}*${sourceText}\n{{IE_${linkIndex}}}klik di sini{{/IE_${linkIndex}}}`;
                    }).join('\n\n');
                } else {
                    visualResultsText = matches.map((item, i) => {
                        const cleanTitle = cleanWhatsappMarkdown(item.title);
                        const cleanSource = cleanWhatsappMarkdown(item.source);
                        const sourceText = cleanSource ? ` — _${cleanSource}_` : '';
                        return `${i + 1}. *${cleanTitle}*${sourceText}\n${item.link}`;
                    }).join('\n\n');
                }
            } else {
                visualResultsText = '_(Tidak ditemukan hasil visual yang cocok)_';
            }

            // 5. Build full message body
            const lensUrl = `https://lens.google.com/uploadbyurl?url=${encodeURIComponent(imageUrl)}&hl=id`;
            const botName = config?.botName || 'XezBOT';

            // Google Lens Verified fake quotes & context (blue tick styling)
            // Menggunakan 0@s.whatsapp.net agar centang biru native dari WhatsApp muncul
            const fakeLensQuote = {
                key: {
                    fromMe: false,
                    participant: '0@s.whatsapp.net',
                    remoteJid: '0@s.whatsapp.net',
                    id: 'LENS-' + Math.random().toString(36).substring(2).toUpperCase()
                },
                message: {
                    locationMessage: {
                        degreesLatitude: 37.4220,
                        degreesLongitude: -122.0841,
                        name: 'Google Lens',
                        address: 'Visual Search by Google'
                    }
                }
            };

            const lensContextInfo = {
                isForwarded: true,
                forwardingScore: 999,
                forwardedNewsletterMessageInfo: {
                    newsletterJid: '120363233827255152@newsletter',
                    serverMessageId: 1,
                    newsletterName: 'Google Lens'
                }
            };

            let bodyText = `🔍 *G O O G L E   L E N S*\n\n` +
                aiOverviewText +
                `📊 *Hasil Pencarian Visual (${matches.length}):*\n\n` +
                visualResultsText;

            // 6. Send message
            if (generateLinkContent && linksArray.length > 0) {
                const { message, messageId } = generateLinkContent(
                    bodyText,
                    linksArray,
                    fakeLensQuote,
                    {
                        headerText: '🔍 GOOGLE LENS',
                        footer: `${botName} • Google Lens`,
                        citations: citationsArray
                    }
                );

                // Inject custom newsletter/forwarding info into contextInfo
                if (message?.botForwardedMessage?.message?.richResponseMessage?.contextInfo) {
                    const ctx = message.botForwardedMessage.message.richResponseMessage.contextInfo;
                    ctx.isForwarded = true;
                    ctx.forwardingScore = 999;
                    ctx.forwardedNewsletterMessageInfo = {
                        newsletterJid: '120363233827255152@newsletter',
                        serverMessageId: 1,
                        newsletterName: 'Google Lens'
                    };
                }

                await sock.relayMessage(from, message, { messageId });

                // Send the Google Lens button separately as a second message
                await sendButtons(sock, from, {
                    body: `🔗 Klik tombol di bawah untuk membuka hasil lengkap di Google Lens.`,
                    footer: `${botName} • Google Lens`,
                    buttons: [
                        {
                            type: 'url',
                            display_text: '🌐 Buka Google Lens',
                            url: lensUrl
                        }
                    ],
                    quoted: fakeLensQuote,
                    contextInfo: lensContextInfo
                });
            } else {
                // Fallback to sending buttons/plain text
                if (bodyText.length > 4000) {
                    await sock.sendMessage(from, { 
                        text: bodyText,
                        contextInfo: lensContextInfo
                    }, { quoted: fakeLensQuote });

                    await sendButtons(sock, from, {
                        body: `🔗 Klik tombol di bawah untuk membuka hasil di Google Lens.`,
                        footer: `${botName} • Google Lens`,
                        buttons: [
                            {
                                type: 'url',
                                display_text: '🌐 Buka Google Lens',
                                url: lensUrl
                            }
                        ],
                        quoted: fakeLensQuote,
                        contextInfo: lensContextInfo
                    });
                } else {
                    await sendButtons(sock, from, {
                        body: bodyText,
                        footer: `${botName} • Google Lens`,
                        buttons: [
                            {
                                type: 'url',
                                display_text: '🌐 Buka Google Lens',
                                url: lensUrl
                            }
                        ],
                        quoted: fakeLensQuote,
                        contextInfo: lensContextInfo
                    });
                }
            }

            // Set reaction success
            await sock.sendMessage(from, { react: { text: "✅", key: msg.key } });

        } catch (err) {
            console.error('[Lens Command Error]', err);
            await sock.sendMessage(from, { react: { text: "❌", key: msg.key } });
            
            await sock.sendMessage(from, { 
                text: `> ​​❌ *E R R O R*\n> \u200B\u200B_Gagal melakukan pencarian Google Lens via SerpAPI. Coba lagi._\n> \u200B\u200B\`Detail: ${err.message}\`` 
            });
        }
    }
};

