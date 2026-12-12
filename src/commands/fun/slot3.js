'use strict';

/**
 * .slot3 — XezBOT Arcade (Skema embedded_screens PERSIS parser Android W4B 2.26.34.74)
 *
 * Hasil bedah APK (DEBUG/slot2/apk_analysis, README seksi 44):
 * unifiedResponse Android membaca: response_id, chunk_id, surface, product,
 * thread_type, sections, footer_sections, poll_id, embedded_screens
 *   -> { id, title, content[{viewModel}], tabs[{id, tab_header, header, body,
 *        sections, step_entries, viewModel, sources, artifacts }], step_entries }
 * plus nested_responses dan primitive GenAIChainOfThoughtStepPrimitive.
 *
 * Pemakaian:
 *   .slot3        -> kirim semua varian M1-M7 (berlabel)
 *   .slot3 m2     -> hanya varian M2 (3 tab)
 *   .slot3 m1 m4  -> kombinasi bebas
 */

const crypto = require('crypto');
const { generateWAMessageFromContent } = require('@whiskeysockets/baileys');

const HTML = '<html><head><style>html,body{margin:0;height:100%;background:#0d2818;color:#fff;font-family:sans-serif}.tabs{display:flex;gap:6px;padding:8px}.tab{padding:6px 12px;font-size:12px;font-weight:900;color:#9fb8a8}.tab.on{color:#4ade80;border-bottom:2px solid #4ade80}.c{text-align:center;padding-top:30px}.t{font-size:18px;font-weight:900;color:#4ade80}</style></head><body><div class="tabs"><div class="tab on">Dino Runner</div><div class="tab">Tic Tac Toe</div><div class="tab">Doom</div></div><div class="c"><div style="font-size:50px">🎰</div><div class="t">XezBOT ARCADE</div></div></body></html>';

function SR() {
    return { __typename: 'GenAISearchResultPrimitive', sources: [{ source_type: 'THIRD_PARTY', source_display_name: 'XezBOT Arcade', source_url: '', source_subtitle: 'XezBOT' }] };
}
function FOA() {
    return { __typename: 'FOAHtmlPrimitiveDemoDONOTUSE', trusted_sources: ['api.xez.my.id'], payload: HTML };
}
function Single(p) {
    return { __typename: 'GenAISingleLayoutViewModel', primitive: p };
}
function VM(p) {
    return { viewModel: Single(p) };
}
const ALERT = { messageType: 2, messageText: '[ UNSUPPORTED_TYPE - GenAISearchResultPrimitive]' };

function send(label, uo, sock, targetJid) {
    const wam = generateWAMessageFromContent(targetJid, {
        messageContextInfo: {
            deviceListMetadata: {},
            deviceListMetadataVersion: 2,
            botMetadata: { messageDisclaimerText: label, botResponseId: crypto.randomUUID() }
        },
        botForwardedMessage: { message: { richResponseMessage: {
            messageType: 1,
            submessages: [ALERT],
            unifiedResponse: { data: Buffer.from(JSON.stringify(uo)).toString('base64') },
            contextInfo: { forwardingScore: 1, isForwarded: true, forwardedAiBotMessageInfo: { botJid: '867051314767696@bot' }, forwardOrigin: 4 }
        } } }
    }, {});
    return sock.relayMessage(targetJid, wam.message, { messageId: wam.key.id });
}

function buildVariants() {
    const v = {};
    v.m1 = { label: '[M1] ES android schema', uo: {
        response_id: crypto.randomUUID(),
        sections: [Single(SR())],
        embedded_screens: [{
            id: 'screen-0',
            title: 'XezBOT Arcade',
            content: [VM(FOA())],
            tabs: [{ id: 'tab-0', tab_header: { title: 'Dino Runner' }, header: { title: 'XezBOT Arcade' }, body: { text: '3 game dalam satu layar' } }]
        }]
    } };
    v.m2 = { label: '[M2] ES 3 tabs', uo: {
        response_id: crypto.randomUUID(),
        sections: [Single(SR())],
        embedded_screens: [{
            id: 'arcade',
            title: 'XezBOT Mini Games',
            content: [VM(FOA())],
            tabs: [
                { id: 'dino', tab_header: { title: 'Dino Runner' }, sections: [Single(FOA())] },
                { id: 'ttt', tab_header: { title: 'Tic Tac Toe' }, sections: [Single(FOA())] },
                { id: 'doom', tab_header: { title: 'Doom' }, sections: [Single(FOA())] }
            ]
        }]
    } };
    v.m3 = { label: '[M3] tabs viewModel', uo: {
        response_id: crypto.randomUUID(),
        sections: [Single(SR())],
        embedded_screens: [{
            id: 's0',
            title: 'XezBOT Arcade',
            tabs: [
                { id: 't0', tab_header: { title: 'Dino Runner' }, viewModel: Single(FOA()), artifacts: [] },
                { id: 't1', tab_header: { title: 'Tic Tac Toe' }, viewModel: Single(FOA()), artifacts: [] },
                { id: 't2', tab_header: { title: 'Doom' }, viewModel: Single(FOA()), artifacts: [] }
            ]
        }]
    } };
    v.m4 = { label: '[M4] nested_responses', uo: {
        response_id: crypto.randomUUID(),
        sections: [Single(SR())],
        nested_responses: [{
            response_id: crypto.randomUUID(),
            sections: [Single(FOA())],
            embedded_screens: [{ id: 'n0', title: 'XezBOT Arcade', content: [VM(FOA())] }]
        }]
    } };
    v.m5 = { label: '[M5] chain-of-thought steps', uo: {
        response_id: crypto.randomUUID(),
        sections: [
            Single(SR()),
            Single({ __typename: 'GenAIChainOfThoughtStepPrimitive', title: 'Membuka XezBOT Arcade', state: 'FINISHED', steps: [{ id: 's1', title: 'Menyiapkan game', body: { text: 'XezBOT Arcade' } }] })
        ],
        embedded_screens: [{
            id: 's1',
            title: 'XezBOT Arcade',
            content: [VM(FOA())],
            step_entries: [{ id: 'se1', title: 'Game siap', header: { title: 'XezBOT' }, body: { text: 'Ketuk untuk membuka' } }]
        }]
    } };
    v.m6 = { label: '[M6] content+sources+tabs', uo: {
        response_id: crypto.randomUUID(),
        sections: [Single(SR())],
        embedded_screens: [{
            id: 'main',
            title: 'XezBOT Mini Games',
            content: [
                { viewModel: { __typename: 'GenAISingleLayoutViewModel', primitive: FOA() } },
                { viewModel: { sources: [{ source_type: 'THIRD_PARTY', source_display_name: 'XezBOT Arcade', source_url: 'https://api.xez.my.id/game', source_subtitle: 'XezBOT' }] } }
            ],
            tabs: [{ id: 'game', tab_header: { title: 'XezBOT Arcade' }, viewModel: Single(FOA()) }]
        }]
    } };
    v.m7 = { label: '[M7] full repo fields', uo: {
        response_id: crypto.randomUUID(),
        chunk_id: crypto.randomUUID(),
        surface: 'CHAT',
        product: 'META_AI',
        thread_type: 'default',
        sections: [Single(SR())],
        embedded_screens: [{
            id: 'arcade-full',
            title: 'XezBOT Arcade',
            content: [VM(FOA())],
            tabs: [
                { id: 't0', tab_header: { title: 'Dino Runner' }, viewModel: Single(FOA()) },
                { id: 't1', tab_header: { title: 'Tic Tac Toe' }, viewModel: Single(FOA()) },
                { id: 't2', tab_header: { title: 'Doom' }, viewModel: Single(FOA()) }
            ],
            step_entries: []
        }]
    } };
    return v;
}

async function sendVariants(sock, targetJid, keys) {
    const variants = buildVariants();
    const chosen = keys && keys.length ? keys : Object.keys(variants);
    const results = [];
    for (const key of chosen) {
        const idx = key.toLowerCase().replace(/[^a-z0-9]/g, '');
        const v = variants[idx];
        if (!v) continue;
        await send(v.label, v.uo, sock, targetJid);
        results.push(idx);
        await new Promise((r) => setTimeout(r, 2500));
    }
    return results;
}

module.exports = {
    name: 'slot3',
    aliases: ['slots3', 'arcadem', 'slotm'],
    description: 'XezBOT Arcade — skema embedded_screens persis parser Android W4B 2.26.34.74 (.slot3 [m1-m7])',

    async execute({ sock, from, msg, chat, args = [] }) {
        const targetJid = from || chat || msg?.key?.remoteJid;
        try {
            if (msg?.key) {
                await sock.sendMessage(targetJid, { react: { text: '🕹️', key: msg.key } }).catch(() => {});
            }
            const keys = (args || []).filter((a) => /^m[1-7]$/i.test(a.trim()));
            const sent = await sendVariants(sock, targetJid, keys);
            console.log(`[SLOT3] varian terkirim: ${sent.join(',') || 'semua'} ke ${targetJid}`);
        } catch (err) {
            console.error('[SLOT3] Error:', err);
            await sock.sendMessage(targetJid, { text: `❌ Gagal slot3: ${err.message}` }).catch(() => {});
        }
    },

    async run({ sock, m, from, chat, args = [] }) {
        const targetJid = from || chat || m?.key?.remoteJid;
        const keys = (args || []).filter((a) => /^m[1-7]$/i.test(a.trim()));
        return await sendVariants(sock, targetJid, keys);
    },

    sendVariants
};

