const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { generateMessageIDV2, generateWAMessageFromContent, proto } = require('@whiskeysockets/baileys');

const PREFS_FILE = path.join(__dirname, '..', '..', 'data', 'tt_design_prefs.json');
const VALID_TEMPLATES = ['default', 'v3'];

function normalizeUserKey(sender) {
    return String(sender || '').trim().replace(/:\d+(?=@)/, '');
}

function loadPrefs() {
    try {
        if (!fs.existsSync(PREFS_FILE)) return {};
        const raw = JSON.parse(fs.readFileSync(PREFS_FILE, 'utf8'));
        return raw && typeof raw === 'object' ? raw : {};
    } catch (_) {
        return {};
    }
}

function savePrefs(prefs) {
    const dir = path.dirname(PREFS_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(PREFS_FILE, JSON.stringify(prefs, null, 2));
}

function getUserTemplate(sender) {
    const key = normalizeUserKey(sender);
    if (!key) return 'default';
    const prefs = loadPrefs();
    const tpl = prefs[key];
    return VALID_TEMPLATES.includes(tpl) ? tpl : 'default';
}

function setUserTemplate(sender, templateId) {
    const tpl = String(templateId || '').toLowerCase().trim();
    if (!VALID_TEMPLATES.includes(tpl)) return null;
    const key = normalizeUserKey(sender);
    if (!key) return null;
    const prefs = loadPrefs();
    prefs[key] = tpl;
    savePrefs(prefs);
    return tpl;
}

function escHtml(s) {
    return String(s ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function buildTikTokV3Html({ author, nickname, duration, resLabel, resValue, fpsLabel, fpsValue, sizeLabel, sizeValue }) {
    const authorStr = String(author || '@tiktok_user');
    const nickStr = String(nickname && nickname !== '-' ? nickname : authorStr.replace(/^@/, ''));
    const icoCopy = '<svg class="ico ico-cp" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
    const icoOk = '<svg class="ico ico-ok" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#25F4EE" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" style="display:none"><path d="M5 13l4 4L19 7"/></svg>';
    const cpBtn = `<span class="cp">${icoCopy}${icoOk}</span>`;

    const mkFullRow = (label, val, accentCls = '') => {
        const stack = val.length > 18;
        const lines = stack ? Math.max(1, Math.ceil(val.length / 23)) : 1;
        const h = stack ? (38 + lines * 20) : 38;
        const html = stack
            ? `<div class="box full stack cpbox" data-copy="${escHtml(val)}" onclick="cpBox(this)"><div class="toprow"><span class="k">${escHtml(label)}</span>${cpBtn}</div><div class="v ${accentCls} wrap">${escHtml(val)}</div></div>`
            : `<div class="box full cpbox" data-copy="${escHtml(val)}" onclick="cpBox(this)"><span class="k">${escHtml(label)}</span><span class="rval"><span class="v ${accentCls}">${escHtml(val)}</span>${cpBtn}</span></div>`;
        return { html, h };
    };

    const aRow = mkFullRow('Author', authorStr, 'accent');
    const nRow = mkFullRow('Nickname', nickStr, '');

    const items = [
        { k: 'Duration', v: String(duration || '00:00') },
        { k: String(resLabel || 'Resolution'), v: String(resValue || 'Unknown') },
        { k: String(fpsLabel || 'FPS Asli'), v: String(fpsValue || '30 FPS') },
        { k: String(sizeLabel || 'Ukuran Asli'), v: String(sizeValue || '0 MB') }
    ];
    const isWide = (s) => s.includes('→') || s.length > 14;
    const rowsHtml = [aRow.html, nRow.html];
    const rowHeights = [aRow.h, nRow.h];

    let i = 0;
    while (i < items.length) {
        const cur = items[i];
        const nxt = items[i + 1];
        if (!isWide(cur.v) && nxt && !isWide(nxt.v)) {
            rowsHtml.push(`<div class="box"><div class="k">${escHtml(cur.k)}</div><div class="v">${escHtml(cur.v)}</div></div>`);
            rowsHtml.push(`<div class="box"><div class="k">${escHtml(nxt.k)}</div><div class="v">${escHtml(nxt.v)}</div></div>`);
            rowHeights.push(52);
            i += 2;
        } else {
            const vCls = cur.v.includes('→') ? 'v arrow' : 'v';
            rowsHtml.push(`<div class="box full"><span class="k">${escHtml(cur.k)}</span><span class="${vCls}">${escHtml(cur.v)}</span></div>`);
            rowHeights.push(38);
            i += 1;
        }
    }

    const bodyH = 84 + rowHeights.reduce((a, b) => a + b, 0) + (rowHeights.length - 1) * 8 + 10;
    const svgLogo = '<svg width="26" height="28" viewBox="-2 -2 28 28" fill="none"><path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1V9.01a6.33 6.33 0 0 0-.79-.05 6.34 6.34 0 0 0-6.34 6.34 6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.33-6.34V8.69a8.18 8.18 0 0 0 4.78 1.52V6.76a4.85 4.85 0 0 1-1.01-.07z" fill="#25F4EE" transform="translate(-0.7,-0.7)"/><path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1V9.01a6.33 6.33 0 0 0-.79-.05 6.34 6.34 0 0 0-6.34 6.34 6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.33-6.34V8.69a8.18 8.18 0 0 0 4.78 1.52V6.76a4.85 4.85 0 0 1-1.01-.07z" fill="#FE2C55" transform="translate(0.7,0.7)"/><path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1V9.01a6.33 6.33 0 0 0-.79-.05 6.34 6.34 0 0 0-6.34 6.34 6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.33-6.34V8.69a8.18 8.18 0 0 0 4.78 1.52V6.76a4.85 4.85 0 0 1-1.01-.07z" fill="#fff"/></svg>';
    const script = '<script>function fb(t,cb){try{var a=document.createElement("textarea");a.value=t;a.style.position="fixed";a.style.opacity="0";document.body.appendChild(a);a.focus();a.select();document.execCommand("copy");document.body.removeChild(a);cb();}catch(_){}}function cpBox(el){var t=el.getAttribute("data-copy")||"";var cb=function(){var c=el.querySelector(".ico-cp"),k=el.querySelector(".ico-ok");if(c&&k){c.style.display="none";k.style.display="block";setTimeout(function(){k.style.display="none";c.style.display="block";},1400);}};if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(t).then(cb).catch(function(){fb(t,cb);});}else{fb(t,cb);}}</script>';
    return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{margin:0;padding:0;box-sizing:border-box}html,body{background:transparent;width:100%;height:${bodyH}px;overflow:hidden;font-family:system-ui,-apple-system,sans-serif}.outer{width:100%;height:auto;padding:1.5px;border-radius:15px;background:linear-gradient(135deg,#25F4EE,#FE2C55)}.card{width:100%;background:#0d1117;border-radius:13.5px;padding:13px 15px}.brand{display:flex;align-items:center;justify-content:center;gap:9px;font-size:22px;font-weight:800;color:#fff;padding-bottom:10px;border-bottom:1px solid #21262d;margin-bottom:10px}.grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}.box{background:#161b22;border-radius:9px;padding:8px 10px;min-width:0}.full{grid-column:1 / -1;display:flex;justify-content:space-between;align-items:center;gap:10px}.full.stack{flex-direction:column;align-items:flex-start;gap:4px}.toprow{width:100%;display:flex;justify-content:space-between;align-items:center}.rval{display:flex;align-items:center;gap:7px;min-width:0}.cpbox{cursor:pointer;-webkit-tap-highlight-color:transparent}.cpbox:active{opacity:.8}.cp{display:inline-flex;align-items:center;justify-content:center;color:#8b949e;background:#21262d;width:24px;height:22px;border-radius:6px;flex-shrink:0}.k{font-size:11px;color:#8b949e;text-transform:uppercase;letter-spacing:.4px;flex-shrink:0}.v{font-size:13.5px;font-weight:700;color:#f0f6fc;margin-top:2px;font-variant-numeric:tabular-nums}.full .v{margin-top:0;text-align:right}.v.arrow{font-size:12px;white-space:nowrap}.v.accent{color:#25F4EE}.v.wrap{text-align:left;word-break:break-word;line-height:1.35}</style></head><body><div class="outer"><div class="card"><div class="brand">${svgLogo}<span>TikTok</span></div><div class="grid">${rowsHtml.join('')}</div></div></div>${script}</body></html>`;
}

function buildTikTokRichPayload(cardMeta, caption, opts = {}) {
    const { THINKING_VERIFICATION_METADATA, buildQuotedContextInfo } = require('../commands/rich/thinking2');
    const html = buildTikTokV3Html(cardMeta);
    const cap = String(caption || '').trim();
    const quotedCtx = buildQuotedContextInfo(opts.quoted, opts.botUserId);
    const stepEntries = Array.isArray(opts.stepEntries) && opts.stepEntries.length > 0
        ? opts.stepEntries
        : [{ __typename: 'GenAIStepThoughtEntry', header: 'TikTok V3', body: 'Kartu metadata & caption disusun.' }];

    const unified = {
        __typename: 'GenAIUnifiedResponse',
        response_id: opts.responseId || crypto.randomUUID(),
        sections: [
            {
                __typename: 'GenAIUnifiedResponseSection',
                view_model: {
                    __typename: 'GenAISingleLayoutViewModel',
                    primitive: {
                        __typename: 'GenAIaeacdsnwHtmlPrimitive',
                        payload: html,
                        trusted_sources: ['xezbot.dev']
                    }
                }
            },
            ...(cap ? [
                {
                    __typename: 'GenAIUnifiedResponseSection',
                    view_model: {
                        __typename: 'GenAISingleLayoutViewModel',
                        primitive: {
                            __typename: 'GenAIFollowUpSuggestionPillPrimitive',
                            prompt_text: 'Caption',
                            prompt_type: 'SUGGESTED_PROMPT'
                        }
                    }
                },
                {
                    view_model: {
                        __typename: 'GenAIAddonActionLayoutViewModel',
                        addon_action_type: 'COPY_TO_CLIPBOARD',
                        addon_action_alignment: 'END',
                        primitives: [{ __typename: 'GenAIMarkdownTextUXPrimitive', text: cap, inline_entities: [] }]
                    }
                }
            ] : []),
            {
                __typename: 'GenAIUnifiedResponseSection',
                header: 'XezBOT',
                view_model: {
                    __typename: 'GenAISingleLayoutViewModel',
                    primitive: {
                        __typename: 'GenAILabelPrimitive',
                        variant: 'POSITIVE',
                        text: 'ⓘ XezBOT',
                        background_color_override: '#0A2540FF',
                        text_color_override: '#CCE5FFFF'
                    }
                }
            },
            {
                __typename: 'GenAIUnifiedResponseSection',
                view_model: {
                    __typename: 'GenAISingleLayoutViewModel',
                    primitive: {
                        __typename: 'GenAIBotProgressStatusPrimitive',
                        title: opts.statusTitle || 'Selesai',
                        is_in_progress: false,
                        icon: 'SUCCESS'
                    }
                }
            }
        ],
        embedded_screens: [{
            __typename: 'FOAUnifiedResponseEmbeddedScreen',
            title: 'Thoughts',
            content: [{
                __typename: 'FOAEmbeddedScreenContentTabbed',
                tabs: [{
                    __typename: 'FOAUnifiedResponseTab',
                    id: 'steps',
                    tab_header: 'Steps',
                    sections: [],
                    step_entries: stepEntries
                }]
            }]
        }]
    };

    return {
        messageContextInfo: {
            messageSecret: 'cSAAZsNHTS8MowycXjzHyl8FiLtXC0eXAK6Bbb4uUJE=',
            deviceListMetadata: {},
            deviceListMetadataVersion: 2,
            botMetadata: { verificationMetadata: THINKING_VERIFICATION_METADATA }
        },
        botForwardedMessage: {
            message: {
                richResponseMessage: {
                    submessages: [],
                    messageType: 1,
                    unifiedResponse: { data: Buffer.from(JSON.stringify(unified)).toString('base64') },
                    contextInfo: {
                        forwardingScore: 3,
                        isForwarded: true,
                        forwardedAiBotMessageInfo: { botJid: '259786046210223@bot' },
                        forwardOrigin: 4,
                        ...quotedCtx
                    }
                }
            }
        }
    };
}

async function sendTikTokRichCard(sock, from, cardMeta, caption, opts = {}) {
    const payload = buildTikTokRichPayload(cardMeta, caption, opts);
    const msgId = generateMessageIDV2(sock.user?.id);
    const wam = generateWAMessageFromContent(from, payload, { messageId: msgId, additionalAttributes: { type: 'text' } });
    await sock.relayMessage(from, wam.message, { messageId: msgId });
    await new Promise(r => setTimeout(r, 120));
    await sock.relayMessage(from, {
        botForwardedMessage: {
            message: {
                protocolMessage: {
                    key: { remoteJid: from, fromMe: true, id: msgId },
                    type: proto.Message.ProtocolMessage.Type.MESSAGE_EDIT,
                    timestampMs: Date.now(),
                    editedMessage: payload
                }
            }
        }
    }, { messageId: generateMessageIDV2(sock.user?.id) }).catch(() => {});
    return msgId;
}

async function createTikTokThinkingTracker(sock, msg, from, sender, url, opts = {}) {
    const { buildThinking2Payload, THINKING_VERIFICATION_METADATA, buildQuotedContextInfo } = require('../commands/rich/thinking2');
    const replyOpts = { quoted: msg, botUserId: sock.user?.id };
    const quotedCtx = buildQuotedContextInfo(msg, sock.user?.id);
    const startAll = Date.now();
    const responseId = crypto.randomUUID();
    const msgId = generateMessageIDV2(sock.user?.id);
    const queueId = opts.queueId || '#1';

    const senderJid = msg?.key?.fromMe
        ? (sock.user?.id || '')
        : (msg?.key?.participant || msg?.key?.remoteJid || from || sender || '');
    let phoneJid = senderJid.endsWith('@lid') ? '' : senderJid;
    if (!phoneJid) {
        const alt = msg?.key?.participantAlt || msg?.key?.remoteJidAlt || '';
        if (alt && !alt.endsWith('@lid')) phoneJid = alt;
    }
    if (!phoneJid) {
        try {
            const { getPnForLid } = require('./lidCache');
            const pn = getPnForLid(senderJid);
            if (pn) phoneJid = pn.includes('@') ? pn : `${pn}@s.whatsapp.net`;
        } catch (_) {}
    }
    if (!phoneJid && sock?.signalRepository?.lidMapping?.getPNForLID) {
        try {
            const resolved = await sock.signalRepository.lidMapping.getPNForLID(senderJid.split('@')[0]);
            if (resolved) phoneJid = resolved.includes('@') ? resolved : `${resolved}@s.whatsapp.net`;
        } catch (_) {}
    }
    const senderNumber = phoneJid ? phoneJid.split('@')[0].split(':')[0] : '';
    const requesterName = msg?.pushName || '-';
    const isGroupChat = String(from || '').endsWith('@g.us');
    let groupName = '-';
    if (isGroupChat) {
        try { groupName = (await sock.groupMetadata(from))?.subject || '-'; } catch (_) {}
    }
    const altJid = msg?.key?.participantAlt || msg?.key?.remoteJidAlt || '';
    const lidJid = senderJid.endsWith('@lid') ? senderJid : (altJid.endsWith('@lid') ? altJid : '');

    let queueInfo = 'Slot unduhan tersedia';
    try {
        const { pools } = require('./concurrency');
        queueInfo = `Unduhan aktif: ${pools.download.active} • Antrean menunggu: ${pools.download.queue.length}`;
    } catch (_) {}

    const activeFlags = [];
    if (opts.hasDownscale) activeFlags.push('--downscale');
    if (opts.hasSmallsize) activeFlags.push('--smallsize');
    if (opts.forcePhoto) activeFlags.push('--foto');
    if (opts.force60Fps) activeFlags.push('-60fps');

    const stepEntries = [];
    const buildStepImage = (img) => {
        if (!img?.url) return null;
        const w = img.width || 720;
        const h = img.height || 1280;
        const mime = img.mimeType || 'image/jpeg';
        return {
            __typename: 'GenAIImagePrimitive',
            asset_query_status: 'FETCHED',
            preview_image: { url: img.url, mime_type: mime, width: w, height: h },
            full_image: { url: img.url, mime_type: mime, width: w, height: h },
            source: {
                source_type: 'IMAGE_GEN',
                source_display_name: img.name || 'tiktok.jpg'
            }
        };
    };
    const addStep = (header, lines, extra = {}) => {
        const entry = {
            __typename: 'GenAIStepThoughtEntry',
            header,
            body: (Array.isArray(lines) ? lines : [lines]).join('\n')
        };
        if (Array.isArray(extra.sources) && extra.sources.length > 0) {
            entry.sources = extra.sources
                .filter(s => s?.url)
                .map(s => ({
                    __typename: 'GenAIStepWebLinkSource',
                    url: s.url,
                    title: s.title || s.url,
                    favicon_url: s.favicon_url || 'https://www.tiktok.com/favicon.ico'
                }));
        }
        if (Array.isArray(extra.images) && extra.images.length > 0) {
            const artifacts = extra.images.map(buildStepImage).filter(Boolean);
            if (artifacts.length > 0) entry.artifacts = artifacts;
        }
        stepEntries.push(entry);
    };

    const formatElapsed = (ms) => {
        const totalSec = Math.max(0, ms) / 1000;
        const minutes = Math.floor(totalSec / 60);
        const seconds = totalSec - minutes * 60;
        return minutes > 0 ? `${minutes} menit ${seconds.toFixed(1)} detik` : `${seconds.toFixed(1)} detik`;
    };

    addStep('Pengguna & Konteks Chat', [
        `Nama: ${requesterName}`,
        `Nomer: ${senderNumber || '-'}`,
        ...(lidJid ? [`LID: ${lidJid}`] : []),
        ...(isGroupChat ? [`Grup: ${groupName}`, `JID Grup: ${from}`] : [`Tipe Chat: Private Chat`, `JID Chat: ${from}`]),
        `ID Antrean: ${queueId}`
    ]);
    addStep('Pembacaan Argumen & Opsi', [
        `URL: ${url}`,
        `Opsi aktif: ${activeFlags.length ? activeFlags.join(' ') : 'Standar (tanpa opsi tambahan)'}`
    ]);
    addStep('Validasi Tautan TikTok', [`Tautan terdeteksi: ${url}`, 'Format URL valid dan siap diproses.'], {
        sources: [{ url, title: 'Tautan TikTok', favicon_url: 'https://www.tiktok.com/favicon.ico' }]
    });
    addStep('Pengecekan Antrean & Kapasitas Unduhan', [queueInfo, 'Slot tersedia, proses langsung dijalankan.']);
    addStep('Penyiapan Sesi & Penyimpanan Sementara', [`Sesi ${queueId} dibuat.`, 'Lokasi penyimpanan sementara disiapkan.']);

    const sendEditMsg = (editedMessage) => sock.relayMessage(from, {
        botForwardedMessage: {
            message: {
                protocolMessage: {
                    key: { remoteJid: from, fromMe: true, id: msgId },
                    type: proto.Message.ProtocolMessage.Type.MESSAGE_EDIT,
                    timestampMs: Date.now(),
                    editedMessage
                }
            }
        }
    }, { messageId: generateMessageIDV2(sock.user?.id) });

    await sock.relayMessage(from, generateWAMessageFromContent(
        from,
        buildThinking2Payload('Memproses URL TikTok...', stepEntries, responseId, replyOpts),
        { messageId: msgId, additionalAttributes: { type: 'text' } }
    ).message, { messageId: msgId });

    let lastCardMeta = null;
    let lastCaption = '';
    let processMs = 0;

    return {
        startAll,
        msgKey: { remoteJid: from, fromMe: true, id: msgId },
        addStep,
        formatElapsed,
        setPhase: (titleText) => sendEditMsg(buildThinking2Payload(titleText, stepEntries, responseId, replyOpts)).catch(() => {}),
        finish: async (cardMeta, caption) => {
            lastCardMeta = cardMeta;
            lastCaption = caption;
            processMs = Date.now() - startAll;
            addStep('Total Waktu Pemrosesan', [
                `${formatElapsed(processMs)} (${processMs} ms)`,
                'Dihitung dari perintah diterima sampai video siap dikirim.'
            ]);
            const payload = buildTikTokRichPayload(cardMeta, caption, {
                responseId,
                statusTitle: 'Selesai',
                stepEntries,
                ...replyOpts
            });
            await sendEditMsg(payload).catch(() => {});
        },
        updatePostSend: async (sendMs, resText, durText, sizeText) => {
            if (!lastCardMeta) return;
            const totalMs = Date.now() - startAll;
            addStep('Pengiriman Video ke WhatsApp', [
                `Durasi pengiriman: ${formatElapsed(sendMs)} (${sendMs} ms)`,
                `Video ${resText} • ${durText} • ${sizeText} terkirim.`
            ]);
            addStep('Total Waktu Keseluruhan (Hingga Terkirim)', [
                `${formatElapsed(totalMs)} (${totalMs} ms)`,
                `Pemrosesan ${formatElapsed(processMs)} + Pengiriman ${formatElapsed(sendMs)}`
            ]);
            const payload = buildTikTokRichPayload(lastCardMeta, lastCaption, {
                responseId,
                statusTitle: 'Selesai',
                stepEntries,
                ...replyOpts
            });
            await sendEditMsg(payload).catch(() => {});
        },
        fail: async (errorText) => {
            const payload = {
                messageContextInfo: {
                    messageSecret: 'cSAAZsNHTS8MowycXjzHyl8FiLtXC0eXAK6Bbb4uUJE=',
                    deviceListMetadata: {},
                    deviceListMetadataVersion: 2,
                    botMetadata: { verificationMetadata: THINKING_VERIFICATION_METADATA }
                },
                botForwardedMessage: {
                    message: {
                        richResponseMessage: {
                            submessages: [],
                            messageType: 1,
                            unifiedResponse: {
                                data: Buffer.from(JSON.stringify({
                                    __typename: 'GenAIUnifiedResponse',
                                    response_id: responseId,
                                    sections: [{
                                        __typename: 'GenAIUnifiedResponseSection',
                                        view_model: {
                                            __typename: 'GenAISingleLayoutViewModel',
                                            primitive: { __typename: 'GenAIMarkdownTextUXPrimitive', text: errorText }
                                        }
                                    }]
                                })).toString('base64')
                            },
                            contextInfo: {
                                forwardingScore: 3,
                                isForwarded: true,
                                forwardedAiBotMessageInfo: { botJid: '259786046210223@bot' },
                                forwardOrigin: 4,
                                ...quotedCtx
                            }
                        }
                    }
                }
            };
            await sendEditMsg(payload).catch(() => {});
        }
    };
}

module.exports = {
    VALID_TEMPLATES,
    getUserTemplate,
    setUserTemplate,
    buildTikTokV3Html,
    buildTikTokRichPayload,
    sendTikTokRichCard,
    createTikTokThinkingTracker
};

