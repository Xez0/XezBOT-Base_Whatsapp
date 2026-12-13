/**
 * .lm (List Messages)
 * 
 * Menampilkan daftar pesan terbaru dalam chat/grup ini (dari pesan paling baru ke yang lama),
 * beserta -rowid SQLite, tipe pesan, pengirim, dan cuplikan teks.
 * Memungkinkan compile relay langsung via '→ -<id>' atau run via '$ -<id>' tanpa harus me-reply pesan.
 * 
 * Penggunaan:
 *   .lm          → Menampilkan 10 pesan terakhir (terbaru di atas)
 *   .lm <jumlah> → Menampilkan N pesan terakhir (tanpa batas maksimal)
 *   .lm all      → Menampilkan seluruh riwayat pesan
 *   → -<rowid>   → Compile pesan dengan rowid tersebut (contoh: → -1)
 *   $ -<rowid>   → Langsung relay pesan dengan rowid tersebut (contoh: $ -1)
 */

'use strict';

const db = require('../../lib/db');
const { getRealMessage, detectMessageType, findContextInfo } = require('./crm');

function formatDateTime(timestamp) {
    if (!timestamp) return '--/--/---- --:--:--';
    const num = Number(timestamp);
    const ms = num > 1e11 ? num : num * 1000;
    const date = new Date(ms);
    if (Number.isNaN(date.getTime())) return '--/--/---- --:--:--';

    const options = { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false };
    const parts = new Intl.DateTimeFormat('id-ID', options).formatToParts(date);
    const m = {};
    for (const p of parts) m[p.type] = p.value;
    return `${m.day}/${m.month}/${m.year} ${m.hour}:${m.minute}:${m.second}`;
}

function getMessageType(msgObj) {
    if (!msgObj || typeof msgObj !== 'object') return 'unknown';
    const real = getRealMessage(msgObj) || msgObj;
    const keys = Object.keys(real).filter(k => !['messageContextInfo', 'senderKeyDistributionMessage'].includes(k));
    if (!keys.length) return 'unknown';

    if (real.botForwardedMessage) return 'botForwarded (AI Rich)';
    if (real.interactiveMessage) return 'interactiveMessage';
    if (real.pollCreationMessage || real.pollCreationMessageV2 || real.pollCreationMessageV3) return 'pollCreation';
    if (real.protocolMessage) {
        const type = real.protocolMessage.type;
        if (type === 0 || type === 'REVOKE') return 'protocol (Revoke)';
        if (type === 14 || type === 'MESSAGE_EDIT') return 'protocol (Edit)';
        return `protocol (${type})`;
    }
    if (real.secretEncryptedMessage) return 'secretEncrypted';
    if (real.groupStatusMessage || real.groupStatusMessageV2) return 'groupStatus';
    if (real.albumMessage) return 'albumMessage';
    return keys[0];
}

function getPreviewText(msgObj) {
    if (!msgObj || typeof msgObj !== 'object') return '-';
    const real = getRealMessage(msgObj) || msgObj;

    if (typeof real.conversation === 'string' && real.conversation) {
        return real.conversation;
    }
    if (real.extendedTextMessage?.text) {
        return real.extendedTextMessage.text;
    }
    if (real.imageMessage) {
        return real.imageMessage.caption ? `📷 ${real.imageMessage.caption}` : '📷 [Gambar]';
    }
    if (real.videoMessage) {
        return real.videoMessage.caption ? `🎥 ${real.videoMessage.caption}` : '🎥 [Video]';
    }
    if (real.audioMessage) {
        return real.audioMessage.ptt ? '🎵 [Voice Note / PTT]' : '🎵 [Audio]';
    }
    if (real.stickerMessage) {
        return '🎨 [Sticker]';
    }
    if (real.documentMessage || real.documentWithCaptionMessage) {
        const doc = real.documentMessage || real.documentWithCaptionMessage?.message?.documentMessage;
        return `📄 [Dokumen] ${doc?.fileName || ''}`.trim();
    }
    if (real.reactionMessage) {
        return `💬 [Reaksi] ${real.reactionMessage.text || ''}`.trim();
    }
    if (real.protocolMessage) {
        const type = real.protocolMessage.type;
        if (type === 0 || type === 'REVOKE') return '🗑️ [Hapus Pesan / Revoke]';
        if (type === 14 || type === 'MESSAGE_EDIT') return '✏️ [Pesan Telah Diedit]';
        return `⚙️ [Protocol Message type=${type}]`;
    }
    if (real.secretEncryptedMessage) {
        return '🔐 [Pesan Terenkripsi / SecretEncryptedMessage]';
    }
    if (real.pollCreationMessage || real.pollCreationMessageV2 || real.pollCreationMessageV3) {
        const poll = real.pollCreationMessage || real.pollCreationMessageV2 || real.pollCreationMessageV3;
        return `📊 [Polling] ${poll?.name || ''}`.trim();
    }
    if (real.interactiveMessage) {
        const header = real.interactiveMessage.header?.title || '';
        const body = real.interactiveMessage.body?.text || '';
        return `🔘 [Interactive] ${header || body || ''}`.trim();
    }

    const firstKey = Object.keys(real).find(k => !['messageContextInfo', 'senderKeyDistributionMessage'].includes(k));
    return firstKey ? `[${firstKey}]` : '-';
}

function getDisplaySender(entry, myJid) {
    const data = entry.data || {};
    const key = data.key || {};

    if (key.fromMe) {
        const myPhone = (myJid || '').split('@')[0].split(':')[0];
        return myPhone ? `Me (${myPhone})` : 'Me';
    }

    const pushName = data.pushName;
    const participant = key.participant || key.participantAlt || entry.sender || key.remoteJid || '';
    
    let phone = '';
    if (key.participantAlt && key.participantAlt.includes('@s.whatsapp.net')) {
        phone = key.participantAlt.split('@')[0].split(':')[0];
    } else if (participant.includes('@s.whatsapp.net')) {
        phone = participant.split('@')[0].split(':')[0];
    } else {
        phone = participant.split('@')[0].split(':')[0];
    }

    if (pushName && phone) {
        return `${pushName} (${phone})`;
    }
    if (pushName) return pushName;
    if (phone) return phone;
    return 'Unknown';
}

module.exports = {
    name: 'lm',
    aliases: ['listmsg', 'listmessage', 'lastchat'],
    ownerOnly: false,
    description: 'Menampilkan riwayat pesan terkini beserta -rowid untuk compile relay',
    async execute({ sock, from, msg, text, args, isOwner, sender }) {
        if (!isOwner) {
            const { isGroupTrustAllowed } = require('../../lib/groupTrust');
            const isTrusted = from && sender && from.endsWith('@g.us') && (
                isGroupTrustAllowed(from, sender, 'lm') ||
                isGroupTrustAllowed(from, sender, 'crm') ||
                isGroupTrustAllowed(from, sender, '→')
            );
            if (!isTrusted) return;
        }

        const isHelp = args && args.some(a => ['-h', '--help', '-help', 'help', '-?', '?'].includes(String(a).toLowerCase()));
        if (isHelp) {
            const divider = '─────────────────────';
            const helpText = [
                `[ PANDUAN : .lm ]`,
                divider,
                `Melihat riwayat pesan dalam chat/grup untuk compile relay.`,
                ``,
                `*Penggunaan:*`,
                `• \`.lm\`               : Tampilkan 10 pesan terakhir`,
                `• \`.lm <jumlah>\`      : Tampilkan N pesan (contoh: \`.lm 5\`)`,
                `• \`.lm all\`           : Tampilkan semua riwayat pesan`,
                `• \`.lm <reply/tag> <jumlah>\` : Filter pesan hanya dari user tersebut (default 10)`,
                `  Contoh: \`.lm @user 5\` atau reply pesan dengan \`.lm\``,
                `• \`.lm -h\`            : Tampilkan panduan ini`,
                ``,
                `*Aksi Pesan:*`,
                `• \`→ -<nomor/rowid>\` : Compile pesan target ke file relay (contoh: \`→ -1\`, \`→ -1321874\`)`,
                `• \`$ -<nomor/rowid>\` : Langsung relay pesan target (contoh: \`$ -1\`, \`$ -1321874\`)`,
                `• \`$$ -<nomor/rowid>\`: Jalankan kode compiled pesan target (contoh: \`$$ -1\`, \`$$ -1321874\`)`,
                divider
            ].join('\n');

            return await sock.sendMessage(from, { text: helpText }, { quoted: msg });
        }

        const contextInfo = (findContextInfo && findContextInfo(msg.message)) || msg.message?.extendedTextMessage?.contextInfo || {};
        const rawText = String(text || '').trim();

        // 1. Deteksi Target Participant (Tag / Reply / -t)
        let targetParticipant = null;

        // Dari mention contextInfo
        if (contextInfo?.mentionedJid && contextInfo.mentionedJid.length > 0) {
            targetParticipant = contextInfo.mentionedJid[0];
        }

        // Dari regex tag text @628xxx
        if (!targetParticipant) {
            const tagMatch = rawText.match(/@(\d{9,16})/);
            if (tagMatch) targetParticipant = tagMatch[1] + '@s.whatsapp.net';
        }

        // Dari regex -t 628xxx
        if (!targetParticipant) {
            const tMatch = rawText.match(/-t\s+(\d{9,16})/i);
            if (tMatch) targetParticipant = tMatch[1] + '@s.whatsapp.net';
        }

        // Dari reply pesan (quotedMessage)
        if (!targetParticipant && contextInfo?.quotedMessage) {
            targetParticipant = contextInfo.participant || contextInfo.remoteJid || null;
        }

        // Dari argumen jika ada nomor telepon langsung
        if (!targetParticipant && args && args.length > 0) {
            for (const a of args) {
                const clean = String(a).replace(/[@+]/g, '').trim();
                if (/^\d{9,16}$/.test(clean)) {
                    targetParticipant = clean + '@s.whatsapp.net';
                    break;
                }
            }
        }

        // 2. Deteksi Limit
        let limit = 10;
        if (args && args.length > 0) {
            for (const a of args) {
                const raw = String(a).trim().toLowerCase();
                if (['all', 'semua', 'max', 'unlimited'].includes(raw)) {
                    limit = 0; // 0 = tanpa batas
                    break;
                }
                // Skip mention / nomor target saat membaca nilai limit
                if (raw.startsWith('@') || raw === '-t' || (/^\d{9,16}$/.test(raw) && raw.length > 6)) {
                    continue;
                }
                const parsed = parseInt(raw, 10);
                if (Number.isFinite(parsed) && parsed > 0 && parsed <= 500) {
                    limit = parsed;
                    break;
                }
            }
        }

        try {
            const rows = await db.getRecentMessages(from, limit, targetParticipant);
            if (!rows.length) {
                const targetDisplay = targetParticipant ? ` dari @${targetParticipant.replace(/[^0-9]/g, '')}` : '';
                const emptyMsg = `Tidak ada pesan tersimpan${targetDisplay} di chat ini.`;
                return await sock.sendMessage(from, { text: emptyMsg, mentions: targetParticipant ? [targetParticipant] : [] }, { quoted: msg });
            }

            // Simpan snapshot list terbaru untuk chat ini agar target -1 s/d -N 100% presisi
            global.lastLmCache = global.lastLmCache || new Map();
            global.lastLmCache.set(from, rows);

            const divider = '─────────────────────';
            const targetHeader = targetParticipant ? ` | @${targetParticipant.replace(/[^0-9]/g, '')}` : '';
            const lines = [
                `[ LIST MESSAGES : ${rows.length}${targetHeader} ]`,
                divider
            ];

            const total = rows.length;

            for (let i = 0; i < total; i++) {
                const r = rows[i];
                const itemNum = total - i;

                const msgData = r.data || {};
                const innerMsg = msgData.message || {};
                const realMsg = getRealMessage(innerMsg) || innerMsg;
                const protocol = (detectMessageType && detectMessageType(realMsg)) || getMessageType(innerMsg);
                const senderName = getDisplaySender(r, sock.user?.id);
                const timeStr = formatDateTime(r.timestamp);
                const rawPreview = getPreviewText(innerMsg);
                const cleanPreview = String(rawPreview || '-').replace(/\r?\n/g, ' ').replace(/\s+/g, ' ').trim();
                const previewSnippet = cleanPreview.length > 80 ? cleanPreview.slice(0, 80).trim() + '...' : (cleanPreview || '-');
                const stanzaId = r.id || msgData.key?.id || '-';

                lines.push(`*[${String(itemNum).padStart(2, '0')}]* ${timeStr}`);
                lines.push(`Sender   : ${senderName}`);
                lines.push(`Protocol : ${protocol}`);
                lines.push(`StanzaID : ${stanzaId}`);
                lines.push(`RowID    : ${r.rowid}`);
                lines.push(`Message  : ${previewSnippet}`);
                lines.push(divider);

                // Pengaman panjang teks WhatsApp (~60.000 karakter)
                if (lines.join('\n').length > 58000 && i < total - 1) {
                    lines.push(`[!] (Sisa ${total - 1 - i} pesan dipotong agar pesan tidak melebihi batas teks WhatsApp)`);
                    lines.push(divider);
                    break;
                }
            }

            await sock.sendMessage(from, { text: lines.join('\n') }, { quoted: msg });
        } catch (err) {
            console.error('[LM] Error listing messages:', err);
            await sock.sendMessage(from, { text: 'Gagal memuat list pesan: ' + (err?.message || err) }, { quoted: msg });
        }
    }
};

