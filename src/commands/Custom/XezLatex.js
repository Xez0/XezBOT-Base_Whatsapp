'use strict';

/**
 * XezLatex.js — Custom Typename LaTeX Formula Component
 * Direktori: src/commands/Custom/
 * 
 * Menggunakan arsitektur native formula LaTeX yang 100% PERSIS seperti .latex:
 * • DPI 600 ultra-sharp dari CodeCogs CDN
 * • Sharp auto-trim threshold 10 + padding transparan (top 15, bottom 20, left 5, right 5)
 * • Auto word splitting maxLen 14 (mencegah teks terpotong di batas gelembung WhatsApp)
 * • Clamped scaling 0.4 s/d 0.6 dengan batas lebar maksimal 320 px
 * • Upload media Baileys ke @newsletter via sock.waUploadToServer
 * • Silent deletion command trigger message
 * • Single relayMessage native submessage type 8 (LaTeX) tanpa micro-poke / edit
 * • Typename Kustom: XezLatex
 */

const { XEZ_TYPENAMES } = require('../../lib/XezRich');

module.exports = {
    name: 'XezLatex',
    aliases: ['xezlatex'],
    ownerOnly: true,
    customTypename: 'XezLatex',
    primitiveTypename: XEZ_TYPENAMES.Latex,
    description: 'Render text kustom sebagai formula LaTeX dengan custom Typename XezLatex (100% persis seperti .latex).',

    async execute({ sock, from, msg, args = [] }) {
        const input = args.join(' ').trim();
        
        let latexExpression = input || 'E=mc^2';

        let targetLines = [];
        let isDirectImage = false;
        let directImgUrl = '';

        if (input.startsWith('http://') || input.startsWith('https://')) {
            isDirectImage = true;
            directImgUrl = input;
            targetLines = ['Latex'];
        } else {
            const words = (input || 'E=mc^2').split(' ');
            let curLine = '';
            const maxLen = 14; // Diperkecil agar teks tidak kelebaran dan tidak menjadi terlalu kecil saat discale
            for (let w of words) {
                // Jika satu kata sangat panjang melebihi maxLen, pecah paksa agar tidak kepanjangan (mencegah terpotong di WA)
                if (w.length > maxLen) {
                    if (curLine) {
                        targetLines.push(curLine.trim());
                        curLine = '';
                    }
                    let tempW = w;
                    while (tempW.length > maxLen) {
                        targetLines.push(tempW.substring(0, maxLen));
                        tempW = tempW.substring(maxLen);
                    }
                    curLine = tempW + ' ';
                } else if ((curLine + w).length > maxLen) {
                    if (curLine) targetLines.push(curLine.trim());
                    curLine = w + ' ';
                } else {
                    curLine += w + ' ';
                }
            }
            if (curLine) targetLines.push(curLine.trim());
        }

        try {
            // Delete the user's command message silently persis seperti .latex
            await sock.sendMessage(from, { delete: msg.key }).catch(() => {});

            const { prepareWAMessageMedia } = require('@whiskeysockets/baileys');
            const sharp = require('sharp');

            const processedLines = [];

            // Proses semua baris untuk mendapatkan dimensi aslinya
            for (let i = 0; i < targetLines.length; i++) {
                const lineText = targetLines[i];
                let lineFormula = lineText.replace(/ /g, '\\ ');
                
                let imgUrl = directImgUrl;
                if (!isDirectImage) {
                    const encodedFormula = encodeURIComponent(lineFormula);
                    // Gunakan dpi 600 agar gambar super tajam sesuai request
                    imgUrl = `https://latex.codecogs.com/png.image?%5Cdpi%7B600%7D${encodedFormula}`;
                }

                try {
                    const response = await fetch(imgUrl);
                    if (response.ok) {
                        const arrayBuffer = await response.arrayBuffer();
                        const buffer = Buffer.from(arrayBuffer);
                        
                        // Trim lalu beri padding secukupnya (left 5 agar tidak ada spasi di awal)
                        const paddedBuffer = await sharp(buffer)
                            .trim({ threshold: 10 })
                            .extend({
                                top: 15,
                                bottom: 20,
                                left: 5,
                                right: 5,
                                background: { r: 0, g: 0, b: 0, alpha: 0 }
                            })
                            .toBuffer();
                            
                        const metadata = await sharp(paddedBuffer).metadata();
                        
                        processedLines.push({
                            lineText,
                            imgUrl,
                            buffer: paddedBuffer,
                            nativeWidth: metadata.width || 100,
                            nativeHeight: metadata.height || 50
                        });
                    }
                } catch (uploadErr) {
                    console.error(`[XEZLATEX CDN UPLOAD ERROR - Line ${i}]`, uploadErr);
                }
            }

            // Cari baris terpanjang untuk menentukan skala global
            const maxNativeWidth = Math.max(...processedLines.map(l => l.nativeWidth), 1);
            
            // Batas lebar bubble chat WA (sedikit dilebarkan agar tidak terlalu cepat mengecil)
            const TARGET_MAX_WIDTH = 310;
            
            // Scale agar baris terpanjang pas di TARGET_MAX_WIDTH.
            let globalScale = TARGET_MAX_WIDTH / maxNativeWidth;
            
            // Limit skala untuk DPI 600 (gambar default-nya sudah besar 2x lipat dari DPI 300)
            // maksimal 0.6 (agar teks pendek tidak raksasa)
            // minimal 0.4 (agar teks panjang tidak burik/terlalu kecil)
            if (globalScale > 0.6) globalScale = 0.6;
            if (globalScale < 0.4) globalScale = 0.4;

            const expressions = [];

            for (let i = 0; i < processedLines.length; i++) {
                const line = processedLines[i];
                
                // Terapkan skala yang sama untuk semua baris
                let finalWidth = Math.round(line.nativeWidth * globalScale);
                let finalHeight = Math.round(line.nativeHeight * globalScale);
                
                // Mencegah finalWidth melebihi batas absolut WhatsApp (mencegah terpotong di kanan)
                if (finalWidth > 320) {
                    const ratio = 320 / finalWidth;
                    finalWidth = 320;
                    finalHeight = Math.round(finalHeight * ratio);
                }

                const media = await prepareWAMessageMedia(
                    { image: line.buffer },
                    { upload: sock.waUploadToServer, jid: '@newsletter' }
                );
                const finalImgUrl = Object.values(media)[0]?.url || line.imgUrl;

                expressions.push({
                    latexExpression: line.lineText,
                    url: finalImgUrl,
                    width: finalWidth,
                    height: finalHeight,
                    fontHeight: 24,
                    // Set padding di meta ke 0, karena padding visual sudah diurus oleh Sharp
                    imageTopPadding: 0,
                    imageLeadingPadding: 0,
                    imageBottomPadding: 0,
                    imageTrailingPadding: 0
                });
            }

            const safeText = targetLines.join('\n') + 'ㅤ';

            // Target reply detection
            let targetQuote = undefined;
            if (msg?.message?.extendedTextMessage?.contextInfo?.quotedMessage) {
                const ctx = msg.message.extendedTextMessage.contextInfo;
                targetQuote = {
                    key: {
                        remoteJid: from,
                        fromMe: ctx.participant === (sock.user?.id || '').split(':')[0] + '@s.whatsapp.net',
                        id: ctx.stanzaId,
                        participant: ctx.participant
                    },
                    message: ctx.quotedMessage
                };
            }

            // Payload 100% PERSIS seperti .latex (unifiedResponse: { data: "" } agar WhatsApp native LaTeX render)
            const payload = {
                messageContextInfo: {
                    deviceListMetadata: {},
                    deviceListMetadataVersion: 2,
                    botMetadata: {
                        messageDisclaimerText: "",
                        richResponseSourcesMetadata: {
                            sources: []
                        }
                    },
                    contextInfo: {
                        isForwarded: true,
                        forwardedAiBotMessageInfo: {
                            botJid: "0@bot"
                        }
                    }
                },
                botForwardedMessage: {
                    message: {
                        richResponseMessage: {
                            messageType: 1,
                            submessages: [
                                {
                                    messageType: 8,
                                    latexMetadata: {
                                        text: safeText,
                                        expressions: expressions
                                    }
                                }
                            ],
                            unifiedResponse: {
                                data: ""
                            },
                            contextInfo: {
                                forwardingScore: 1,
                                isForwarded: true,
                                forwardedAiBotMessageInfo: {
                                    botJid: "0@bot"
                                },
                                forwardOrigin: 4,
                                ...(targetQuote ? {
                                    stanzaId: targetQuote.key.id,
                                    participant: targetQuote.key.participant,
                                    quotedMessage: targetQuote.message
                                } : {})
                            }
                        }
                    }
                }
            };

            await sock.relayMessage(from, payload, {});
        } catch (err) {
            console.error('[XEZLATEX CMD] Error:', err);
        }
    }
};
