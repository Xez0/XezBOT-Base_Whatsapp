'use strict';

/**
 * .slot2 / .slots2 — XezBOT Arcade via Sheet "Lihat perincian" (FINAL, TERBUKTI)
 *
 * Struktur = v85 D85-3 yang TERBUKTI WORK di HP (bukti screenshot 01:12:
 * klik "Lihat perincian" -> bottom sheet menampilkan game 3-tab penuh):
 * - botMetadata.botSourcesMetadata  : JSON string {sources: [...]} — kartu sumber
 *   per game (Dino/TTT/Doom) dengan sourceProviderUrl -> halaman game
 * - botMetadata.pluginMetadata      : {provider, pluginType, searchProviderUrl} —
 *   membuat sheet merender halaman game (searchProviderUrl)
 * - botMetadata.verificationMetadata: proof XezBOT (v31/v85 — yang terbukti)
 * - richResponseMessage             : markdown 'XezBOT' + submessage 'XezBOT'
 * - additionalAttributes type:text + generateMessageIDV2(sock.user.id)
 */

const crypto = require('crypto');
const { generateMessageIDV2, generateWAMessageFromContent } = require('@whiskeysockets/baileys');

const GAME_URL = 'https://api.xez.my.id/game';
const ICON = 'https://i.ibb.co.com/LznHDrkh/Columbina.jpg';

// Proof XezBOT asli (terbukti render — sama dengan v85 D85-3)
const VERIFICATION_PROOF = {
    proofs: [{
        version: 1,
        useCase: 1,
        signature: "TklYRUwuTWVzc2FnZUJ1aWxkZXJWNC43LVZlcmlmaWNhdGlvblNpZ25hdHVyZS5NZXRhZGF0YeN55YRyad2+ZA==",
        certificateChain: [
            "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"
        ]
    }]
};

function buildSourcesMetadata(viewer) {
    
    const game = GAME_URL;
    return JSON.stringify({
        sources: [
            {
                provider: 1,
                sourceTitle: '🦕 Chrome Dino Runner 60FPS',
                sourceProviderUrl: game,
                sourceQuery: 'Dino Jump & Obstacle Dodge',
                faviconCdnUrl: ICON,
                citationNumber: 1
            },
            {
                provider: 1,
                sourceTitle: '⭕ Tic Tac Toe AI Opponent',
                sourceProviderUrl: game,
                sourceQuery: 'Grid 3x3 AI Strategy',
                faviconCdnUrl: ICON,
                citationNumber: 2
            },
            {
                provider: 1,
                sourceTitle: '🔫 Mini Doom 3D Raycaster FPS',
                sourceProviderUrl: game,
                sourceQuery: '3D Canvas Raycast Shooter',
                faviconCdnUrl: ICON,
                citationNumber: 3
            }
        ]
    });
}

function buildSlot2Payload(viewer) {
    return {
        messageContextInfo: {
            deviceListMetadata: {},
            deviceListMetadataVersion: 2,
            botMetadata: {
                botResponseId: crypto.randomUUID(),
                verificationMetadata: VERIFICATION_PROOF,
                pluginMetadata: {
                    provider: 1,
                    pluginType: 1,
                    searchProviderUrl: GAME_URL,
                    searchQuery: 'XezBOT 3-in-1 Arcade'
                },
                botSourcesMetadata: buildSourcesMetadata(viewer)
            }
        },
        botForwardedMessage: {
            message: {
                richResponseMessage: {
                    messageType: 1,
                    submessages: [{ messageType: 2, messageText: 'XezBOT' }],
                    unifiedResponse: {
                        data: Buffer.from(JSON.stringify({
                            response_id: crypto.randomUUID(),
                            sections: [{
                                view_model: {
                                    __typename: 'GenAISingleLayoutViewModel',
                                    primitive: { __typename: 'GenAIMarkdownTextUXPrimitive', text: 'XezBOT' }
                                }
                            }]
                        })).toString('base64')
                    },
                    contextInfo: { forwardingScore: 1, isForwarded: true, forwardedAiBotMessageInfo: { botJid: '867051314767696@bot' }, forwardOrigin: 4 }
                }
            }
        }
    };
}

async function sendSlot2(sock, targetJid, viewer) {
    const payload = buildSlot2Payload(viewer);
    const msgId = generateMessageIDV2(sock.user?.id);
    const wam = generateWAMessageFromContent(targetJid, payload, {
        messageId: msgId,
        additionalAttributes: { type: 'text' }
    });
    await sock.relayMessage(targetJid, wam.message, { messageId: msgId });
    return wam;
}

module.exports = {
    name: 'slot2',
    aliases: ['slots2', 'slotcard', 'fruitbonanza2', 'arcade'],
    description: 'XezBOT Arcade — chip Lihat perincian -> sheet game 3-tab (struktur terbukti v85 D85-3)',

    async execute({ sock, from, msg, chat, sender }) {
        const targetJid = from || chat || msg?.key?.remoteJid;
        try {
            if (msg?.key) {
                await sock.sendMessage(targetJid, { react: { text: '🕹️', key: msg.key } }).catch(() => {});
            }
            const wam = await sendSlot2(sock, targetJid, sender);
            console.log(`[SLOT2] Arcade sheet card terkirim ke ${targetJid} (id: ${wam.key.id})`);
            return wam;
        } catch (err) {
            console.error('[SLOT2] Error:', err);
            await sock.sendMessage(targetJid, { text: `❌ Gagal slot2: ${err.message}` }).catch(() => {});
        }
    },

    async run({ sock, m, from, chat, sender }) {
        const targetJid = from || chat || m?.key?.remoteJid;
        return await sendSlot2(sock, targetJid, sender);
    },

    sendSlot2,
    buildSlot2Payload
};

