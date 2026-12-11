'use strict';

const crypto = require('crypto');
const axios = require('axios');
const { generateMessageID } = require('@whiskeysockets/baileys');
const { search: spotifySearch } = require('../../lib/scrapers/scrape-spotifysearch');
const { spotifyDownloader } = require('../../lib/scrapers/scrape-spotifydownloader');
const { runWithReact } = require('../../lib/scraperRunner');
const {
    getUserTemplate,
    setUserTemplate,
    resolveTemplateAlias,
    sendSpotifyRichCard,
} = require('../../lib/spotifyTemplates');

const TEMPLATE_LABELS = {
    default: 'Template 1 (Biasa — Audio Standar)',
    rich: 'Template 2 (GenAIFilePrimitive Podcast)',
};

function isSpotifyUrlOrUri(input) {
    return /(?:open\.spotify\.com\/|spotify\.link\/|spotify:(?:track|album|playlist|episode):)/i.test(String(input || ''));
}

function getTrackUrl(item) {
    if (!item || typeof item !== 'object') return '';
    if (item.source_url) return item.source_url;
    if (item.url) return item.url;
    if (item.link) return item.link;
    if (item.track_id) return `https://open.spotify.com/track/${item.track_id}`;
    return '';
}

module.exports = {
    name: 'spotify',
    aliases: ['spotisearch', 'spotidl'],
    description: 'Cari lagu Spotify (bottom sheet drawer) atau unduh MP3 dari link Spotify',
    category: 'downloader',
    async execute({ sock, from, msg, args = [], usedPrefix = '.', sender }) {
        const userKey = sender || msg?.key?.participant || msg?.key?.remoteJid || from;
        const subCmd = (args[0] || '').toLowerCase();

        if (['-desain', '--desain', 'desain', '-design', '--design', 'design', '-template', '--template', 'template', '-theme', '--theme', 'theme'].includes(subCmd)) {
            const choice = args[1];
            if (choice) {
                const saved = setUserTemplate(userKey, choice);
                if (!saved) {
                    return sock.sendMessage(from, {
                        text: `❌ Pilihan desain tidak dikenal.\n• \`${usedPrefix}spotify -desain 1\` → ${TEMPLATE_LABELS.default}\n• \`${usedPrefix}spotify -desain 2\` → ${TEMPLATE_LABELS.rich}`
                    }, { quoted: msg });
                }
                return sock.sendMessage(from, {
                    text: `✅ Template *.spotify* diubah ke *${TEMPLATE_LABELS[saved]}*.`
                }, { quoted: msg });
            }

            const active = getUserTemplate(userKey);
            const activeLabel = TEMPLATE_LABELS[active] || TEMPLATE_LABELS.default;
            const designMenu = {
                interactiveMessage: {
                    header: { title: '🎨 Pengaturan Desain .spotify', hasMediaAttachment: false },
                    body: {
                        text: `Template aktif saat ini: *${activeLabel}*\n\n` +
                              `1. *${TEMPLATE_LABELS.default}*\n   Kirim audio MP3 standar + teks info.\n\n` +
                              `2. *${TEMPLATE_LABELS.rich}*\n   Kartu Podcast GenAIFilePrimitive (tanpa lirik) dengan cover lagu otomatis (fallback Columbina).`
                    },
                    footer: { text: `XezBOT • Atau ketik ${usedPrefix}spotify -desain <1|2>` },
                    nativeFlowMessage: {
                        buttons: [
                            {
                                name: 'quick_reply',
                                buttonParamsJson: JSON.stringify({
                                    display_text: `${active === 'default' ? '✅ ' : ''}1. Biasa (Audio Standar)`,
                                    id: `${usedPrefix}spotify -desain 1`,
                                }),
                            },
                            {
                                name: 'quick_reply',
                                buttonParamsJson: JSON.stringify({
                                    display_text: `${active === 'rich' ? '✅ ' : ''}2. GenAIFilePrimitive (Podcast)`,
                                    id: `${usedPrefix}spotify -desain 2`,
                                }),
                            },
                        ],
                        messageParamsJson: JSON.stringify({
                            bottom_sheet: {
                                in_thread_buttons_limit: 2,
                                button_title: '🎨 Pilih Template .spotify',
                                list_title: 'Desain Output .spotify',
                            },
                        }),
                    },
                },
                messageContextInfo: { messageSecret: crypto.randomBytes(32) },
            };

            try {
                return await sock.relayMessage(from, designMenu, {
                    messageId: generateMessageID ? generateMessageID() : undefined,
                    additionalNodes: [{
                        tag: 'biz',
                        attrs: {},
                        content: [{
                            tag: 'interactive',
                            attrs: { type: 'native_flow', v: '1' },
                            content: [{ tag: 'native_flow', attrs: { v: '9', name: 'mixed' } }],
                        }],
                    }],
                });
            } catch (_) {
                return sock.sendMessage(from, {
                    text: `🎨 *Desain .spotify* (Aktif: *${activeLabel}*)\n• \`${usedPrefix}spotify -desain 1\` → ${TEMPLATE_LABELS.default}\n• \`${usedPrefix}spotify -desain 2\` → ${TEMPLATE_LABELS.rich}`
                }, { quoted: msg });
            }
        }

        let forceTemplate = null;
        const cleanArgs = [];
        for (const a of args) {
            const low = String(a).toLowerCase();
            if (['--rich', '-rich', '--podcast', '-podcast'].includes(low)) { forceTemplate = 'rich'; continue; }
            if (['--biasa', '-biasa', '--default', '-default'].includes(low)) { forceTemplate = 'default'; continue; }
            cleanArgs.push(a);
        }

        const query = cleanArgs.join(' ').trim();
        if (!query) {
            const active = getUserTemplate(userKey);
            return sock.sendMessage(from, {
                text: `*Spotify Search & Downloader*\n` +
                      `• Cari + Pilih Lagu: \`${usedPrefix}spotify <judul lagu>\`\n` +
                      `• Unduh Langsung: \`${usedPrefix}spotify <url spotify>\`\n` +
                      `• Pilih Desain Output: \`${usedPrefix}spotify -desain\` *(Aktif: ${TEMPLATE_LABELS[active] || TEMPLATE_LABELS.default})*`
            }, { quoted: msg });
        }

        await runWithReact(sock, from, msg, async ({ reply }) => {
            if (isSpotifyUrlOrUri(query)) {
                const res = await spotifyDownloader(query, { limit: 3 });
                if (!res || !res.status) {
                    throw new Error(res?.error || res?.message || 'Gagal mengunduh dari Spotify');
                }
                const tracks = Array.isArray(res.tracks) ? res.tracks : (res.result ? [res.result] : [res]);
                const first = tracks[0] || res;
                const dlUrl = first.url_audio_mp3 || first.download_url || first.url || first.mp3 || first.link;
                const title = first.name_music || first.title || first.name || 'Spotify Audio';
                const artist = first.author || first.artist || first.artists || '-';
                const dur = first.time || first.duration || '';
                const coverUrl = first.cover || first.image || first.thumbnail || first.artwork_url || res.cover || '';

                if (!dlUrl || !/^https?:\/\//i.test(dlUrl)) {
                    throw new Error('Link download MP3 tidak tersedia untuk lagu ini.');
                }

                let audioBuf = null;
                try {
                    const dlRes = await axios.get(dlUrl, {
                        responseType: 'arraybuffer',
                        timeout: 60000,
                        maxContentLength: 80 * 1024 * 1024,
                        headers: { 'User-Agent': 'Mozilla/5.0' }
                    });
                    const buf = Buffer.from(dlRes.data);
                    if (buf.length > 1000) {
                        audioBuf = buf;
                    }
                } catch (_) {}

                const activeTemplate = forceTemplate || getUserTemplate(userKey);
                if (activeTemplate === 'rich') {
                    await sendSpotifyRichCard(sock, from, { title, artist, audioBuf, dlUrl, coverUrl });
                    return;
                }

                await sock.sendMessage(from, {
                    audio: audioBuf || { url: dlUrl },
                    mimetype: 'audio/mpeg',
                    ptt: false,
                    fileName: `${String(title).replace(/[^a-zA-Z0-9._-]/g, '_')}.mp3`
                }, { quoted: msg });

                await reply(
                    `🎵 *Spotify Downloader*\n` +
                    `• *Judul:* ${title}\n` +
                    `• *Artis:* ${artist}` +
                    (dur ? `\n• *Durasi:* ${dur}` : '')
                );
                return;
            }

            const sRes = await spotifySearch(query);
            const rawItems = sRes?.results || sRes?.tracks || sRes?.data || (Array.isArray(sRes) ? sRes : []);
            const items = rawItems.filter(t => getTrackUrl(t)).slice(0, 10);
            if (!items.length) throw new Error(`Lagu "${query}" tidak ditemukan di Spotify.`);

            const summaryLines = items.slice(0, 8).map((t, i) => {
                const title = t.title || t.name || '-';
                const artist = t.artist || t.artists || '-';
                const dur = t.duration || t.duration_formatted || '';
                return `${i + 1}. *${title}* — ${artist}${dur ? ` (${dur})` : ''}`;
            });

            const buttons = items.map((t, i) => {
                const title = String(t.title || t.name || 'Unknown').trim();
                const artist = String(t.artist || t.artists || '-').trim();
                const dur = String(t.duration || t.duration_formatted || '').trim();
                const url = getTrackUrl(t);
                const label = `${i + 1}. ${title} - ${artist}${dur ? ` (${dur})` : ''}`.slice(0, 64);
                return {
                    name: 'quick_reply',
                    buttonParamsJson: JSON.stringify({
                        display_text: label,
                        id: `${usedPrefix}spotify ${url}`
                    })
                };
            });

            const bottomSheetMsg = {
                interactiveMessage: {
                    header: {
                        title: '🎵 Spotify Search & Downloader',
                        hasMediaAttachment: false
                    },
                    body: {
                        text: `Ditemukan *${items.length}* hasil untuk *"${query}"*:\n\n${summaryLines.join('\n')}`
                    },
                    footer: {
                        text: 'XezBOT • Pilih lagu di bawah untuk unduh MP3'
                    },
                    nativeFlowMessage: {
                        buttons,
                        messageParamsJson: JSON.stringify({
                            bottom_sheet: {
                                in_thread_buttons_limit: 1,
                                button_title: `🎵 Pilih Lagu (${items.length})`,
                                list_title: `Hasil: ${query}`.slice(0, 48)
                            }
                        })
                    }
                },
                messageContextInfo: {
                    messageSecret: crypto.randomBytes(32)
                }
            };

            try {
                await sock.relayMessage(from, bottomSheetMsg, {
                    messageId: generateMessageID ? generateMessageID() : undefined,
                    additionalNodes: [{
                        tag: 'biz',
                        attrs: {},
                        content: [{
                            tag: 'interactive',
                            attrs: { type: 'native_flow', v: '1' },
                            content: [{ tag: 'native_flow', attrs: { v: '9', name: 'mixed' } }]
                        }]
                    }]
                });
            } catch (errRelay) {
                console.error('[SPOTIFY] interactive bottom sheet error:', errRelay.message);
                const fallbackLines = items.slice(0, 8).map((t, i) => {
                    const title = t.title || t.name || '-';
                    const artist = t.artist || t.artists || '-';
                    const dur = t.duration || t.duration_formatted || '';
                    const url = getTrackUrl(t);
                    return `${i + 1}. *${title}* — ${artist}${dur ? ` (${dur})` : ''}\n   ${url}`;
                });
                await reply(`*[ S P O T I F Y  S E A R C H ]*\n\n${fallbackLines.join('\n')}\n\n_Ketik \`${usedPrefix}spotify <url>\` untuk mengunduh MP3._`);
            }
        });
    }
};

