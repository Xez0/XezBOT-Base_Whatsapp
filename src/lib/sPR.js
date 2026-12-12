/**
 * sPR.js — Send Per Recipient via Sender Key Exclusion (.cm technique)
 * 
 * Mekanisme:
 * 1. Menentukan daftar 'allowedJids' (Viewer yang membuka gambar & Owner).
 * 2. Seluruh member grup lainnya dimasukkan ke dalam daftar 'excludes'.
 * 3. Cache dan file 'sender-key' untuk grup direset.
 * 4. Pesan dikirim menggunakan Baileys `relayMessage` dengan parameter `exclude`.
 * 5. Baileys hanya membagikan Sender Key (SKDM) kepada allowedJids.
 * 6. Anggota grup lain tidak menerima kunci sehingga pesan ter-censor sepenuhnya (seperti .cm).
 * 7. Retry receipt dicegat via `global.prankExcludes` agar kunci tidak pernah bocor.
 */

const fs = require('fs');
const path = require('path');
const { generateMessageIDV2, jidNormalizedUser, jidDecode } = require('@whiskeysockets/baileys');

async function sendPerRecipient(sock, groupJid, messagePayload, allowedTargets = []) {
    console.log(`[sPR] === START sendPerRecipient (.cm mode) to ${groupJid} ===`);

    try {
        const groupMeta = await sock.groupMetadata(groupJid);
        const participants = groupMeta.participants || [];

        // 1. Kumpulkan seluruh representasi JID/PN/LID dari allowedTargets (Viewer & Owner)
        const normalizedAllowed = [];
        for (const t of allowedTargets) {
            if (!t) continue;
            normalizedAllowed.push(jidNormalizedUser(t));
            const userPart = jidDecode(t)?.user;
            if (userPart) normalizedAllowed.push(userPart);

            try {
                const tLid = await sock.signalRepository.lidMapping.getLIDForPN(t);
                if (tLid) normalizedAllowed.push(jidNormalizedUser(tLid));
            } catch (_) {}

            try {
                const tPn = await sock.signalRepository.lidMapping.getPNForLID(t);
                if (tPn) normalizedAllowed.push(jidNormalizedUser(tPn));
            } catch (_) {}
        }

        const isAllowed = (jid) => {
            const normalized = jidNormalizedUser(jid);
            const userPart = jidDecode(jid)?.user;
            return normalizedAllowed.some(a => a === normalized || a === userPart || (userPart && a.includes(userPart)));
        };

        // 2. Tentukan daftar excludes (seluruh member grup yang BUKAN allowed)
        const excludes = [];
        for (const p of participants) {
            const pJid = p.id;
            if (!isAllowed(pJid)) {
                excludes.push(jidNormalizedUser(pJid));
                try {
                    const pLid = await sock.signalRepository.lidMapping.getLIDForPN(pJid);
                    if (pLid) excludes.push(jidNormalizedUser(pLid));
                } catch (_) {}
                try {
                    const pPn = await sock.signalRepository.lidMapping.getPNForLID(pJid);
                    if (pPn) excludes.push(jidNormalizedUser(pPn));
                } catch (_) {}
            }
        }

        console.log(`[sPR] Allowed Targets:`, allowedTargets);
        console.log(`[sPR] Total Excluded Participants: ${excludes.length}`);

        // 3. Reset cache & file fisik sender-key untuk groupJid
        const sessionPath = path.resolve(process.cwd(), global.sessionName || 'auth_session');
        try {
            if (fs.existsSync(sessionPath)) {
                const files = fs.readdirSync(sessionPath);
                let deletedCount = 0;
                const keysToClear = { 'sender-key': {}, 'sender-key-memory': {} };

                for (const file of files) {
                    if (file.includes('sender-key') && file.includes(groupJid)) {
                        const isMemory = file.startsWith('sender-key-memory-');
                        const category = isMemory ? 'sender-key-memory' : 'sender-key';
                        const idStr = file.replace(category + '-', '').replace('.json', '');
                        const originalIdStr = idStr.replace(/--/g, '::');

                        keysToClear[category][idStr] = null;
                        if (originalIdStr !== idStr) {
                            keysToClear[category][originalIdStr] = null;
                        }

                        fs.unlinkSync(path.join(sessionPath, file));
                        deletedCount++;
                    }
                }

                if (sock.authState && sock.authState.keys && deletedCount > 0) {
                    await sock.authState.keys.set(keysToClear);
                    console.log(`[sPR] Berhasil reset ${deletedCount} cache sender-key untuk grup ${groupJid}`);
                }
            }
        } catch (eReset) {
            console.log('[sPR] Sender-key reset notice:', eReset.message);
        }

        // 4. Daftarkan msgId ke global.prankExcludes agar retry receipt dicegat
        const msgId = generateMessageIDV2(sock.user?.id);
        global.prankExcludes = global.prankExcludes || {};
        global.prankExcludes[msgId] = excludes;

        // 5. Kirim pesan grup via relayMessage dengan exclude parameter
        await sock.relayMessage(groupJid, messagePayload, {
            exclude: excludes,
            messageId: msgId
        });

        console.log(`[sPR] ✅ Berhasil mengirim pesan grup ter-censor ke ${groupJid} (MsgID: ${msgId})!`);
        return msgId;
    } catch (err) {
        console.error('[sPR] ❌ Error in sendPerRecipient:', err);
        throw err;
    }
}

module.exports = { default: sendPerRecipient, sendPerRecipient };
