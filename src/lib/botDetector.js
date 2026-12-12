'use strict';

const fs = require('fs');
const path = require('path');

const REGISTRY_PATH = path.join(__dirname, '../../data/bot_registry.json');

// In-memory cache
let botRegistry = new Map();

function normalizeId(str) {
    if (!str) return '';
    const s = String(str).trim();
    const userPart = s.split('@')[0].split(':')[0];
    return userPart.replace(/[^0-9]/g, '');
}

function loadRegistry() {
    try {
        if (fs.existsSync(REGISTRY_PATH)) {
            const raw = fs.readFileSync(REGISTRY_PATH, 'utf8');
            const data = JSON.parse(raw);
            botRegistry.clear();
            for (const item of data) {
                if (item && item.id) {
                    const cleanId = normalizeId(item.id);
                    botRegistry.set(cleanId, item);
                }
            }
        }
    } catch (e) {
        console.error('[BOT-DETECTOR] Error loading registry:', e.message);
    }
}

function saveRegistry() {
    try {
        const data = Array.from(botRegistry.values());
        fs.writeFileSync(REGISTRY_PATH, JSON.stringify(data, null, 2), 'utf8');
    } catch (e) {
        console.error('[BOT-DETECTOR] Error saving registry:', e.message);
    }
}

// Initial load
loadRegistry();

// Known bot identifiers to preload (Nishika, Pedro, etc.)
const INITIAL_KNOWN_BOTS = [
    { id: '6282226999935', reason: 'Nishika Bot (.crm / .relay engine)' },
    { id: '235570752180455', reason: 'Nishika Bot LID' },
    { id: '5511913372146', reason: 'Pedro Henrique CRM Bot' },
    { id: '10978104242205', reason: 'Pedro Henrique LID' }
];

for (const b of INITIAL_KNOWN_BOTS) {
    const clean = normalizeId(b.id);
    if (!botRegistry.has(clean)) {
        botRegistry.set(clean, {
            id: clean,
            reason: b.reason,
            addedAt: Date.now()
        });
    }
}
saveRegistry();

/**
 * Cek apakah sebuah identifier (JID, LID, PN, nomor) merupakan bot yang terdaftar.
 */
function isKnownBot(identifier) {
    if (!identifier) return false;
    const clean = normalizeId(identifier);
    if (!clean) return false;
    return botRegistry.has(clean);
}

/**
 * Daftarkan bot baru ke registry
 */
function addBot(identifier, reason = 'manual') {
    const clean = normalizeId(identifier);
    if (!clean || clean.length < 5) return false;
    if (botRegistry.has(clean)) return false;
    botRegistry.set(clean, {
        id: clean,
        raw: String(identifier),
        reason,
        addedAt: Date.now()
    });
    saveRegistry();
    console.log(`[BOT-DETECTOR] Auto-registered bot: ${clean} (${reason})`);
    return true;
}

/**
 * Hapus bot dari registry
 */
function removeBot(identifier) {
    const clean = normalizeId(identifier);
    if (!clean) return false;
    const removed = botRegistry.delete(clean);
    if (removed) saveRegistry();
    return removed;
}

/**
 * Ambil daftar seluruh bot terdaftar
 */
function getBotList() {
    return Array.from(botRegistry.values());
}

/**
 * Inspeksi pesan masuk untuk mendeteksi bot secara real-time.
 */
function inspectMessage(msg) {
    if (!msg || !msg.key) return;

    const key = msg.key;
    const msgId = key.id || '';
    const participant = key.participant || key.remoteJid || '';
    const participantAlt = key.participantAlt || '';
    const pushName = msg.pushName || '';
    const m = msg.message || {};

    const text = m.conversation ||
                 m.extendedTextMessage?.text ||
                 m.imageMessage?.caption ||
                 m.videoMessage?.caption ||
                 m.documentMessage?.caption ||
                 '';

    let isBotDetected = false;
    let detectionReason = '';

    // 1. Deteksi berdasarkan Message ID Baileys / Framework Bot (3EB0... / BAE5...)
    if (/^3EB0[A-Za-z0-9_-]{8,}/i.test(msgId)) {
        isBotDetected = true;
        detectionReason = `Baileys Msg ID (${msgId.slice(0, 10)})`;
    } else if (/^BAE5[A-Za-z0-9_-]{8,}/i.test(msgId)) {
        isBotDetected = true;
        detectionReason = `Baileys legacy ID (${msgId.slice(0, 8)})`;
    }

    // 2. Deteksi berdasarkan format output bot CRM / Relay / Checker / Bot Command
    if (!isBotDetected && text) {
        if (text.includes('• Type     :') || text.includes('• Source   : quotedObj') || text.includes('• Source   : store')) {
            isBotDetected = true;
            detectionReason = 'CRM compiler output format';
        } else if (text.includes('*「 ISBOT CHECKER 」*') || text.includes('*「 CHECKER 」*') || text.includes('⚡ Relay Snippet')) {
            isBotDetected = true;
            detectionReason = 'Bot Checker / Relay output format';
        } else if (text.includes('conn.relayMessage(') || text.includes('client.relayMessage(') || text.includes('sock.sendMessage(')) {
            isBotDetected = true;
            detectionReason = 'Bot code emitter signature';
        } else if (text.startsWith('pam grant ') || text.includes('akses ke plugin\n- kebalcrm')) {
            isBotDetected = true;
            detectionReason = 'Plugin manager bot command';
        }
    }

    // 3. Deteksi PushName bot yang jelas
    if (!isBotDetected && pushName) {
        if (/^(~?\s*Nishika|.*ISBOT.*|.*Checker.*|.*WhatsApp Bot.*)$/i.test(pushName)) {
            isBotDetected = true;
            detectionReason = `Bot pushname (${pushName})`;
        }
    }

    if (isBotDetected) {
        if (participant) addBot(participant, detectionReason);
        if (participantAlt) addBot(participantAlt, detectionReason);
    }
}

module.exports = {
    isKnownBot,
    addBot,
    removeBot,
    getBotList,
    inspectMessage,
    normalizeId
};
