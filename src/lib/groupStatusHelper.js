'use strict';

/**
 * Shared Helper for Group Status Commands (.swgc, .swgc2, .swgc5, .swgc6, etc.)
 * Provides resilient participant counting and anti-deduplication contactsArray generation.
 */

global.groupMetadataCache = global.groupMetadataCache || new Map();

/**
 * Resolve participant count for a group JID with robust multi-level caching & fallbacks.
 * Prevents dropping to '1' when group has > 256 members or when WhatsApp servers rate-limit.
 * @param {object} sock Baileys socket
 * @param {string} jid Target group JID
 * @param {number} timeoutMs Max wait time for fresh network query (default 6000ms)
 * @returns {Promise<number>}
 */
async function resolveParticipantCount(sock, jid, timeoutMs = 6000) {
    if (!jid || !jid.endsWith('@g.us')) return 1;

    // 1. Check in-memory cache (fresh within 30 minutes)
    const cached = global.groupMetadataCache.get(jid);
    if (cached && (Date.now() - cached.ts < 30 * 60 * 1000) && cached.count > 1) {
        return cached.count;
    }

    // 2. Fetch fresh metadata from WhatsApp with healthy timeout
    try {
        const meta = await Promise.race([
            sock.groupMetadata(jid),
            new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), timeoutMs))
        ]);

        const count = meta?.participants?.length || meta?.size || (Array.isArray(meta?.participants) ? meta.participants.length : 0);
        if (count > 0) {
            global.groupMetadataCache.set(jid, { count, ts: Date.now() });
            return count;
        }
    } catch (err) {
        // Log warning but continue to fallbacks
    }

    // 3. Fallback: check cached participating groups if available
    try {
        if (typeof sock.groupFetchAllParticipating === 'function') {
            const all = await Promise.race([
                sock.groupFetchAllParticipating(),
                new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 3000))
            ]);
            if (all && all[jid]) {
                const count = all[jid]?.participants?.length || all[jid]?.size || (Array.isArray(all[jid]?.participants) ? all[jid].participants.length : 0);
                if (count > 0) {
                    global.groupMetadataCache.set(jid, { count, ts: Date.now() });
                    return count;
                }
            }
        }
    } catch (_) {}

    // 4. Fallback: check expired cache if previously recorded
    if (cached?.count && cached.count > 1) {
        return cached.count;
    }

    return 1;
}

/**
 * Generate unique dummy contacts array to prevent WhatsApp from deduplicating identical vCards.
 * When vCards are identical, WhatsApp merges them into "1 Kontak".
 * Adding unique FN and TEL/waid ensures WhatsApp displays "{count} Kontak" accurately even for > 256.
 * @param {number} count Total contacts count
 * @returns {Array<{displayName: string, vcard: string}>}
 */
function createDummyContacts(count) {
    const total = Math.max(parseInt(count, 10) || 1, 1);
    return Array.from({ length: total }, (_, i) => ({
        displayName: `M ${i}`,
        vcard: `BEGIN:VCARD\nVERSION:3.0\nFN:M ${i}\nTEL;type=CELL;type=VOICE;waid=1000${i}:+1000${i}\nEND:VCARD`
    }));
}

/**
 * Build fakeStatusQuote for WhatsApp Business blue tick + • Status + contactsArrayMessage
 * @param {string} botName Display name for the contact card
 * @param {number} participantCount Number of contacts to display
 * @returns {object}
 */
function buildFakeStatusQuote(botName, participantCount) {
    const contacts = createDummyContacts(participantCount);
    return {
        key: {
            fromMe: false,
            participant: '0@s.whatsapp.net',
            remoteJid: 'status@broadcast',
            id: 'STATUS-' + Math.random().toString(36).substring(2).toUpperCase()
        },
        message: {
            contactsArrayMessage: {
                displayName: `${botName}`,
                contacts: contacts
            }
        }
    };
}

module.exports = {
    resolveParticipantCount,
    createDummyContacts,
    buildFakeStatusQuote
};
