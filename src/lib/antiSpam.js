/**
 * Anti-Spam / Anti-Ban Engine
 * 
 * Modul terpusat yang mengontrol SEMUA pengiriman pesan bot
 * agar terlihat natural seperti manusia dan menghindari ban WhatsApp.
 * 
 * Fitur:
 * - Global message throttle
 * - Per-group rate limit
 * - Per-user cooldown (adaptive)
 * - Daily message counter
 * - Message queue (FIFO) dengan random delay
 * - Edit message throttle
 * - Presence randomizer
 * - Burst detection
 */

const { delay } = require('@whiskeysockets/baileys');

// ========================================
//  KONFIGURASI ANTI-BAN
// ========================================
const CONFIG = {
    // === Message Limits (INI yang paling penting anti-ban, JANGAN diubah) ===
    globalMsgPerMinute: 25,      // Max pesan per menit (semua grup) — cukup longgar untuk 5-10 grup
    groupMsgPerMinute: 10,       // Max pesan per menit per grup
    dailyMsgLimit: 800,          // Max pesan per hari

    // === Delays (Dipercepat tapi tetap natural) ===
    minDelaySend: 300,           // Min delay antar pesan (ms) — cukup untuk terlihat natural
    maxDelaySend: 900,           // Max delay antar pesan (ms)
    editMessageCooldown: 2000,   // Min interval antar edit pesan per chat (ms)

    // === Cooldowns ===
    userCooldown: 5000,          // Cooldown per user (ms)
    heavyCooldown: 10000,        // Cooldown untuk command berat (ms)
    groupCooldown: 1500,         // Min interval antar respon per grup (ms)

    // === Concurrency ===
    maxGroupsServed: 10,         // Max grup yang dilayani bersamaan

    // === Presence ===
    presenceSkipRate: 0.2,       // 20% chance skip composing (reduced agar lebih natural)
    readMessageSkipRate: 0.15,   // 15% chance skip read receipt

    // === Burst Detection (Lebih longgar tapi tetap aman) ===
    burstThreshold: 8,           // Jika 8+ pesan dalam window (was 5)
    burstWindowMs: 10000,        // ... dalam 10 detik
    burstPauseMs: 15000,         // ... pause 15 detik (was 30)
};

// ---- OWNER NUMBERS FOR AUTO-DELETED COMMAND QUOTES ----
let ownerNumbers = [];
try { const cfg = require('../../config'); if (Array.isArray(cfg?.ownerNumbers)) ownerNumbers = cfg.ownerNumbers; } catch {}

// ========================================
//  STATE
// ========================================

// Global message counter (per minute)
let globalMsgCount = 0;
let globalMsgResetTimer = null;

// Per-group message counter (per minute)
const groupMsgCounters = new Map(); // groupJid -> { count, resetTimer }

// Daily message counter
let dailyMsgCount = 0;
let dailyResetTimer = null;

// Edit message throttle: chatJid -> lastEditTime
const editThrottleMap = new Map();

// Burst detector: recent send timestamps
const recentSends = [];
let burstPaused = false;
let burstPauseUntil = 0;

// Message queue
const messageQueue = [];
let isProcessingQueue = false;

// Active groups being served right now
const activeGroupTasks = new Map(); // groupJid -> count of active tasks

// ========================================
//  INITIALIZATION
// ========================================
function initCounters() {
    // Reset global per-minute counter
    if (!globalMsgResetTimer) {
        globalMsgResetTimer = setInterval(() => {
            globalMsgCount = 0;
        }, 60000);
    }

    // Reset daily counter at midnight
    if (!dailyResetTimer) {
        dailyResetTimer = setInterval(() => {
            dailyMsgCount = 0;
            console.log('[ANTI-BAN] Daily message counter reset');
        }, 24 * 60 * 60 * 1000);
    }
}

// ========================================
//  UTILITY
// ========================================
function randomDelay(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
}

function getGroupMsgCount(groupJid) {
    if (!groupMsgCounters.has(groupJid)) {
        groupMsgCounters.set(groupJid, { count: 0, resetTimer: null });
        // Auto-reset per-group counter every minute
        const entry = groupMsgCounters.get(groupJid);
        entry.resetTimer = setInterval(() => {
            entry.count = 0;
        }, 60000);
    }
    return groupMsgCounters.get(groupJid);
}

// ========================================
//  CHECKS
// ========================================



function isOwnerMessage(jid, options = {}) {
    if (options.isOwner) return true;
    if (jid) {
        const num = jid.split('@')[0].split(':')[0];
        if (ownerNumbers.includes(num)) return true;
    }
    if (options.quoted) {
        const sender = options.quoted.key?.participant || options.quoted.key?.remoteJid;
        if (sender) {
            const num = sender.split('@')[0].split(':')[0];
            if (ownerNumbers.includes(num)) return true;
        }
    }
    return false;
}

/**
 * Check apakah kita bisa mengirim pesan sekarang
 * Returns: { allowed: boolean, reason?: string, waitMs?: number }
 */
function canSendNow(chatJid, options = {}) {
    // Owner bypass anti-spam limits
    if (isOwnerMessage(chatJid, options)) {
        return { allowed: true };
    }

    // Daily limit
    if (dailyMsgCount >= CONFIG.dailyMsgLimit) {
        return { allowed: false, reason: 'daily_limit', waitMs: 0 };
    }

    // Burst detection
    if (burstPaused && Date.now() < burstPauseUntil) {
        const waitMs = burstPauseUntil - Date.now();
        return { allowed: false, reason: 'burst_pause', waitMs };
    }
    burstPaused = false;

    // Global per-minute limit
    if (globalMsgCount >= CONFIG.globalMsgPerMinute) {
        return { allowed: false, reason: 'global_rate', waitMs: 5000 };
    }

    // Per-group per-minute limit
    if (chatJid && chatJid.endsWith('@g.us')) {
        const groupCounter = getGroupMsgCount(chatJid);
        if (groupCounter.count >= CONFIG.groupMsgPerMinute) {
            return { allowed: false, reason: 'group_rate', waitMs: 3000 };
        }
    }

    return { allowed: true };
}

/**
 * Record bahwa kita baru saja mengirim pesan
 */
function recordSend(chatJid) {
    globalMsgCount++;
    dailyMsgCount++;

    if (chatJid && chatJid.endsWith('@g.us')) {
        const groupCounter = getGroupMsgCount(chatJid);
        groupCounter.count++;
    }

    // Burst detection
    const now = Date.now();
    recentSends.push(now);
    // Cleanup old entries
    while (recentSends.length > 0 && recentSends[0] < now - CONFIG.burstWindowMs) {
        recentSends.shift();
    }
    if (recentSends.length >= CONFIG.burstThreshold) {
        burstPaused = true;
        burstPauseUntil = now + CONFIG.burstPauseMs;
        console.log(`[ANTI-BAN] ⚠️ Burst detected! Pausing ${CONFIG.burstPauseMs / 1000}s`);
        recentSends.length = 0; // Clear
    }
}

// ========================================
//  EDIT MESSAGE THROTTLE
// ========================================

/**
 * Check apakah boleh edit pesan di chat ini
 */
function canEditMessage(chatJid) {
    const lastEdit = editThrottleMap.get(chatJid) || 0;
    return (Date.now() - lastEdit) >= CONFIG.editMessageCooldown;
}

function recordEdit(chatJid) {
    editThrottleMap.set(chatJid, Date.now());
}

// ========================================
//  PRESENCE RANDOMIZER
// ========================================

/**
 * Kirim presence update dengan randomisasi
 * Returns true jika presence dikirim, false jika di-skip
 */
async function randomPresence(sock, type, chatJid) {
    if (Math.random() < CONFIG.presenceSkipRate) {
        return false; // Skip presence
    }
    try {
        await sock.sendPresenceUpdate(type, chatJid);
    } catch (e) {
        // Ignore presence errors
    }
    return true;
}

/**
 * Read messages dengan randomisasi
 */
async function randomReadMessage(sock, msgKeys) {
    if (Math.random() < CONFIG.readMessageSkipRate) {
        return false; // Skip read receipt
    }
    try {
        await sock.readMessages(msgKeys);
    } catch (e) {
        // Ignore read errors
    }
    return true;
}

// ========================================
//  WRAPPED SEND MESSAGE (QUEUE-BASED)
// ========================================

function getRealMessage(message) {
    if (!message) return null;
    if (message.ephemeralMessage) return getRealMessage(message.ephemeralMessage.message);
    if (message.viewOnceMessage) return getRealMessage(message.viewOnceMessage.message);
    if (message.viewOnceMessageV2) return getRealMessage(message.viewOnceMessageV2.message);
    if (message.documentWithCaptionMessage) return getRealMessage(message.documentWithCaptionMessage.message);
    if (message.groupStatusMessageV2) return getRealMessage(message.groupStatusMessageV2.message);
    return message;
}

function isAutoDeletedCommand(msg) {
    if (!msg || !msg.message || !msg.key) return false;
    const sender = msg.key.participant || msg.key.remoteJid;
    const senderNum = sender ? sender.split('@')[0].split(':')[0] : '';
    const isOwner = ownerNumbers.includes(senderNum) || msg.key.fromMe;
    
    const realMsg = getRealMessage(msg.message);
    const text = realMsg ? (realMsg.conversation
        || realMsg.extendedTextMessage?.text
        || realMsg.imageMessage?.caption
        || realMsg.videoMessage?.caption
        || '').trim() : '';
        
    const prefixes = /^[.!/]/;
    if (!text || !prefixes.test(text)) return false;

    const commandName = text.slice(1).trim().split(/\s+/)[0].toLowerCase();
    
    const isChatCmd = commandName === 'chat' || commandName === 'c';
    const isPaymentCmd = commandName === 'payment';
    const isTableCmd = ['table', 't', 'tbl', 'table2', 't2', 'tbl2'].includes(commandName);
    const isCodeCmd = commandName === 'code';

    if (isChatCmd || isPaymentCmd) {
        return isOwner;
    }
    if (isTableCmd || isCodeCmd) {
        return true;
    }

    return false;
}

/**
 * Queue sebuah pesan untuk dikirim.
 * Ini adalah pengganti sock.sendMessage() — semua pesan bot HARUS melalui ini.
 */
function queueMessage(sock, jid, content, options = {}) {
    return new Promise((resolve, reject) => {
        // ---- INTERCEPT AUTO-DELETED COMMAND QUOTES ----
        if (options.quoted && isAutoDeletedCommand(options.quoted)) {
            options = { ...options };
            const ctxInfo = options.quoted.message?.extendedTextMessage?.contextInfo 
                || getRealMessage(options.quoted.message)?.extendedTextMessage?.contextInfo;
                
            if (ctxInfo && ctxInfo.quotedMessage) {
                const botJid = sock.user?.id ? sock.user.id.split('@')[0].split(':')[0] + '@s.whatsapp.net' : '';
                options.quoted = {
                    key: {
                        fromMe: ctxInfo.participant === botJid,
                        participant: ctxInfo.participant,
                        remoteJid: jid,
                        id: ctxInfo.stanzaId
                    },
                    message: ctxInfo.quotedMessage
                };
            } else {
                delete options.quoted;
            }
        }

        const textToSearch = content.text || (typeof content === 'string' ? content : '');
        const isCriticalMessage = !!(
            textToSearch.includes('🛑') ||
            textToSearch.includes('❌') ||
            textToSearch.toLowerCase().includes('dibatalkan')
        );

        const isOwner = isOwnerMessage(jid, options);

        // Untuk edit message, bypass queue tapi tetap throttle (kecuali pesan pembatalan/error kritis/owner)
        if (content.edit) {
            if (!isOwner && !isCriticalMessage && !canEditMessage(jid)) {
                resolve(null); // Silently skip throttled edits
                return;
            }
            recordEdit(jid);
            // Edit messages go through with minimal delay
            sock.sendMessage(jid, content, options)
                .then(resolve)
                .catch(reject);
            return;
        }

        // Untuk reaction atau delete message, bypass queue (reaksi dan delete harus cepat)
        if (content.react || content.delete) {
            sock.sendMessage(jid, content, options)
                .then(resolve)
                .catch(reject);
            return;
        }

        // Untuk pesan pembatalan/error kritis atau owner, bypass queue agar instan
        if (isCriticalMessage || isOwner) {
            sock.sendMessage(jid, content, options)
                .then(resolve)
                .catch(reject);
            return;
        }

        // Normal messages go through queue
        messageQueue.push({ sock, jid, content, options, resolve, reject });
        processQueue();
    });
}

// Fast-path tracker
let lastSendTime = 0;

async function processQueue() {
    if (isProcessingQueue) return;
    isProcessingQueue = true;

    while (messageQueue.length > 0) {
        const item = messageQueue.shift();
        const { sock, jid, content, options, resolve, reject } = item;

        const isOwner = isOwnerMessage(jid, options);

        // Check rate limits (owner bypass)
        const check = isOwner ? { allowed: true } : canSendNow(jid, options);
        if (!check.allowed) {
            if (check.reason === 'daily_limit') {
                // Daily limit reached — reject with info
                reject(new Error('Daily message limit reached'));
                continue;
            }
            // Wait and retry
            const waitMs = check.waitMs || 2000;
            await delay(waitMs);
        }

        // Fast-path: jika bot sudah diam > 1.5 detik, skip delay agar respon instan
        const timeSinceLastSend = Date.now() - lastSendTime;
        if (!isOwner && timeSinceLastSend < 1500) {
            const sendDelay = randomDelay(CONFIG.minDelaySend, CONFIG.maxDelaySend);
            await delay(sendDelay);
        }

        try {
            const result = await sock.sendMessage(jid, content, options);
            lastSendTime = Date.now();
            recordSend(jid);
            resolve(result);
        } catch (err) {
            reject(err);
        }
    }

    isProcessingQueue = false;
}

// ========================================
//  SOCK WRAPPER
// ========================================

/**
 * Buat wrapper di atas sock yang memaksa semua sendMessage melalui queue.
 * Usage: const safeSock = wrapSock(sock);
 */
function wrapSock(sock) {
    const wrapped = Object.create(sock);

    wrapped.sendMessage = function (jid, content, options = {}) {
        // ---- FAKE ANDROID MESSAGE ID INJECTION ----
        // Bypass anti-bot stanza ID detection by generating an authentic-looking Android 32-char Hex ID
        if (!options.messageId) {
            const crypto = require('crypto');
            options.messageId = '3E' + crypto.randomBytes(15).toString('hex').toUpperCase();
        }

        // ---- GLOBAL AI BADGE INJECTION FOR PC ----
        const isNewsletterQuote = options.quoted?.key?.participant === '0@s.whatsapp.net' || 
                                  options.quoted?.key?.remoteJid?.endsWith('@newsletter') ||
                                  options.contextInfo?.forwardedNewsletterMessageInfo ||
                                  options.skipBotBadge ||
                                  content?.contextInfo?.forwardedNewsletterMessageInfo;
        if (isNewsletterQuote) {
            options.skipBotBadge = true;
        }

        if (jid && !jid.endsWith('@g.us') && !jid.endsWith('@newsletter') && jid !== 'status@broadcast' && !options.skipBotBadge) {
            options.additionalNodes = options.additionalNodes || [];
            const hasBotNode = options.additionalNodes.some(n => n.tag && n.tag === 'bot');
            if (!hasBotNode) {
                options.additionalNodes.push({ tag: 'bot', attrs: { biz_bot: '1' } });
            }
        }
        return queueMessage(sock, jid, content, options).then(sentMsg => {
            if (sentMsg && global.messageCache && sentMsg.key && sentMsg.key.id) {
                global.messageCache.set(sentMsg.key.id, sentMsg);
                if (global.messageCache.size > 500) {
                    const firstKey = global.messageCache.keys().next().value;
                    global.messageCache.delete(firstKey);
                }
            }
            return sentMsg;
        });
    };

    // Presence with randomization
    wrapped.sendPresenceUpdate = function (type, jid) {
        return randomPresence(sock, type, jid);
    };

    // Read messages with randomization
    wrapped.readMessages = function (keys) {
        return randomReadMessage(sock, keys);
    };

    // Expose original sock for internal use
    wrapped._rawSock = sock;

    return wrapped;
}

// ========================================
//  STATS & MONITORING
// ========================================

function getStats() {
    return {
        globalMsgThisMinute: globalMsgCount,
        dailyMsgCount: dailyMsgCount,
        dailyLimit: CONFIG.dailyMsgLimit,
        dailyPercent: Math.round((dailyMsgCount / CONFIG.dailyMsgLimit) * 100),
        queueLength: messageQueue.length,
        burstPaused,
        activeGroups: activeGroupTasks.size,
    };
}

function isDailyLimitReached() {
    return dailyMsgCount >= CONFIG.dailyMsgLimit;
}

function getDailyPercent() {
    return Math.round((dailyMsgCount / CONFIG.dailyMsgLimit) * 100);
}

// ========================================
//  CLEANUP
// ========================================
function cleanup() {
    if (globalMsgResetTimer) clearInterval(globalMsgResetTimer);
    if (dailyResetTimer) clearInterval(dailyResetTimer);
    for (const [, entry] of groupMsgCounters) {
        if (entry.resetTimer) clearInterval(entry.resetTimer);
    }
    groupMsgCounters.clear();
    editThrottleMap.clear();
}

// Cleanup stale entries every 30 minutes
setInterval(() => {
    // Cleanup edit throttle entries older than 5 minutes
    const now = Date.now();
    for (const [key, val] of editThrottleMap) {
        if (now - val > 5 * 60 * 1000) editThrottleMap.delete(key);
    }
    // Cleanup group counters for groups with 0 count and no recent activity
    for (const [key, entry] of groupMsgCounters) {
        if (entry.count === 0) {
            if (entry.resetTimer) clearInterval(entry.resetTimer);
            groupMsgCounters.delete(key);
        }
    }
}, 30 * 60 * 1000);

// Initialize on load
initCounters();

module.exports = {
    CONFIG,
    wrapSock,
    canSendNow,
    canEditMessage,
    recordEdit,
    randomPresence,
    randomReadMessage,
    isDailyLimitReached,
    getDailyPercent,
    getStats,
    cleanup,
};
