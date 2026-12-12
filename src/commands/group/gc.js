const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { getGroupTrust, trustCommand, untrustCommand } = require('../../lib/groupTrust');
const { getPnForLid } = require('../../lib/lidCache');

// Set command yang secara mutlak khusus Owner
const OWNER_ONLY_COMMANDS = new Set([
    'eval', 'eval2', '$$', 'gc', 'grouptrust', 'pushkontak', 'pushkontakgc', 'pushct',
    'botjoin', 'join', 'delm', 'deletemsg', 'teststatus', 'vip',
    'auto-leave-gc', 'autoleavegc', 'autoleave', 'auto-leave',
    'ads', 'ads0', 'ads2', 'ads3', 'ads4', 'ad2', 'ad4', 'ad0',
    'iklan2', 'iklan4', 'adstest', 'adstest2', 'adstest10', 'adshack', 'adsglitch', 'adexploit',
    'sf', 'sendfile', 'cf', 'createfile', 'savefile'
]);

let staticCmdKeys = null;
function getStaticCommandKeys() {
    if (staticCmdKeys) return staticCmdKeys;
    staticCmdKeys = new Set();
    try {
        const handlerPath = path.join(__dirname, 'handler.js');
        if (fs.existsSync(handlerPath)) {
            const content = fs.readFileSync(handlerPath, 'utf8');
            const match = content.match(/const commands = \{([\s\S]*?)\n\};/);
            if (match) {
                const regex = /'([^']+)'\s*:/g;
                let m;
                while ((m = regex.exec(match[1])) !== null) {
                    staticCmdKeys.add(m[1].toLowerCase());
                }
            }
        }
    } catch (_) {}
    return staticCmdKeys;
}

function getBotCommandInfo(cmdName) {
    const clean = String(cmdName || '').trim().toLowerCase().replace(/^\./, '');
    if (!clean) return { exists: false };

    // 1. Cek daftar command mutlak owner
    if (OWNER_ONLY_COMMANDS.has(clean)) {
        return { exists: true, name: clean, ownerOnly: true };
    }

    // 2. Cek runtime handler (jika sudah di-load)
    try {
        const handler = require('../handler');
        if (handler) {
            if (handler.commands && handler.commands[clean]) {
                const cmd = handler.commands[clean];
                const isOwner = !!(cmd && cmd.ownerOnly);
                return { exists: true, name: clean, ownerOnly: isOwner };
            }
            if (handler.originalCommands && handler.originalCommands[clean]) {
                return { exists: true, name: clean, ownerOnly: true };
            }
            if (handler.customCommands && handler.customCommands[clean]) {
                return { exists: true, name: clean, ownerOnly: true };
            }
        }
    } catch (_) {}

    // 3. Cek static keys dari handler.js
    const staticKeys = getStaticCommandKeys();
    if (staticKeys.has(clean)) {
        const directFile = path.join(__dirname, `${clean}.js`);
        if (fs.existsSync(directFile)) {
            try {
                const mod = require(directFile);
                if (mod && mod.ownerOnly) return { exists: true, name: clean, ownerOnly: true };
            } catch (_) {}
        }
        return { exists: true, name: clean, ownerOnly: false };
    }

    // 4. Cek file langsung di src/commands/<clean>.js
    try {
        const directFile = path.join(__dirname, `${clean}.js`);
        if (fs.existsSync(directFile)) {
            let isOwner = false;
            try {
                const mod = require(directFile);
                if (mod && mod.ownerOnly) isOwner = true;
            } catch (_) {}
            return { exists: true, name: clean, ownerOnly: isOwner };
        }
    } catch (_) {}

    // 5. Cek di folder Original / Custom
    try {
        if (fs.existsSync(path.join(__dirname, 'Original', `${clean}.js`))) return { exists: true, name: clean, ownerOnly: true };
        if (fs.existsSync(path.join(__dirname, 'Custom', `${clean}.js`))) return { exists: true, name: clean, ownerOnly: true };
    } catch (_) {}

    return { exists: false };
}


if (!global._gcSessions) {
    global._gcSessions = new Map();
}
if (!global._gcConsumedTokens) {
    global._gcConsumedTokens = new Set();
}
if (!global._gcConsumedDecisions) {
    global._gcConsumedDecisions = new Map();
}

function parseCommandList(rawInput) {
    if (!rawInput) return [];
    const tokens = String(rawInput)
        .split(/[\s,]+/)
        .map(t => t.trim().toLowerCase().replace(/^\./, ''))
        .filter(Boolean);
    return [...new Set(tokens)];
}

function resolveTarget(msg, args) {
    const ctxInfo = msg?.message?.extendedTextMessage?.contextInfo;
    const mentionedJids = ctxInfo?.mentionedJid || [];
    const quotedParticipant = ctxInfo?.participant;

    const rawArgs = args.slice(1);
    const hasAllFlag = rawArgs.some(a => a.toLowerCase() === '-all' || a.toLowerCase() === '--all');

    let targetType = null;
    let targetJid = null;
    let targetPhone = null;
    let commandArg = '';

    // 1. Tag / Mention (Prioritas: 1 orang via tag)
    if (mentionedJids.length > 0) {
        targetType = 'user';
        targetJid = mentionedJids[0];
        const nonTagArgs = rawArgs.filter(a => {
            if (a.startsWith('@') || a.includes('@')) return false;
            const digits = a.replace(/\D/g, '');
            if (digits.length >= 6 && mentionedJids.some(j => j.includes(digits))) return false;
            return true;
        });
        commandArg = nonTagArgs.join(' ').trim();
    }
    // 2. Reply Pesan (Prioritas: 1 orang via reply)
    else if (quotedParticipant) {
        targetType = 'user';
        targetJid = quotedParticipant;
        commandArg = rawArgs.filter(a => a.toLowerCase() !== '-all' && a.toLowerCase() !== '--all').join(' ').trim();
    }
    // 3. Seluruh Grup (WAJIB menggunakan flag -all)
    else if (hasAllFlag) {
        targetType = 'group';
        const nonAllArgs = rawArgs.filter(a => a.toLowerCase() !== '-all' && a.toLowerCase() !== '--all');
        commandArg = nonAllArgs.join(' ').trim() || '-all';
    }
    // 4. Tidak ada target orang dan tidak ada flag -all
    else {
        return {
            targetType: null,
            targetJid: null,
            targetPhone: null,
            commandArg: rawArgs.join(' ').trim(),
            commands: parseCommandList(rawArgs.join(' ')),
            error: 'MISSING_TARGET_OR_ALL'
        };
    }

    if (targetJid) {
        if (targetJid.endsWith('@lid')) {
            const mapped = getPnForLid(targetJid);
            if (mapped) targetJid = mapped;
        }
        targetPhone = targetJid.split('@')[0].split(':')[0];
    }

    const cleanArg = commandArg.trim().toLowerCase().replace(/^\./, '');
    return {
        targetType,
        targetJid,
        targetPhone,
        commandArg: cleanArg,
        commands: parseCommandList(commandArg)
    };
}

const TRUSTABLE_SPECIAL_COMMANDS = new Set([
    'crm', '→', '➡️', '➡',
    'addnode', 'adn', '↑', '⬆️', '⬆',
    'insp', 'ins', '←', '⬅️', '⬅',
    'runcrm', '$',
    'pl'
]);

function formatCmdDisplay(cmd) {
    if (!cmd) return '';
    const clean = String(cmd).trim().toLowerCase().replace(/^\./, '');
    if (clean === '-all' || clean === 'all') return 'Semua Command (-all)';
    if (['crm', '→', '➡️', '➡'].includes(clean)) return '→ (Panah CRM)';
    if (['addnode', 'adn', '↑', '⬆️', '⬆'].includes(clean)) return '↑ (AddNode)';
    if (['insp', 'ins', '←', '⬅️', '⬅'].includes(clean)) return '← (Inspect)';
    if (['runcrm', '$'].includes(clean)) return '$ (RunCRM)';
    if (['uai', 'uncenai', 'uncen', 'veniceai'].includes(clean)) return '.uai (Hexa AI)';
    if (clean === 'pl') return '.pl (Live Photo)';
    return `.${clean}`;
}

module.exports = {
    name: 'gc',
    aliases: ['grouptrust'],
    description: 'Manajemen hak akses command per grup dan per user',
    ownerOnly: true,

    async execute({ sock, from, sender, isGroup, groupName, msg, args, senderPhone, isOwner }) {
        if (!isGroup) {
            await sock.sendMessage(from, { text: '*Perintah .gc hanya dapat digunakan di dalam grup.*' }, { quoted: msg });
            return;
        }

        const action = args[0] ? args[0].toLowerCase() : '';
        const currentData = getGroupTrust(from);

        // ── AKSI TOMBOL KONFIRMASI (via tombol horizontal Ya / Tidak) ──
        if (action === 'confirm') {
            // HANYA BERAKSI KEPADA OWNER
            if (!isOwner) {
                console.log(`[GC] Tombol konfirmasi diabaikan karena pengirim (${senderPhone || sender}) bukan Owner.`);
                return;
            }

            const choice = (args[1] || '').toLowerCase();
            const token = args[2] || '';

            // HANYA BISA MEMILIH 1 KALI: beri respon jelas jika token sudah pernah diproses
            if (token && global._gcConsumedTokens && global._gcConsumedTokens.has(token)) {
                console.log(`[GC] Token ${token} sudah pernah diproses/dibatalkan sebelumnya (single choice lock aktif).`);
                const prev = global._gcConsumedDecisions?.get(token);
                const prevText = prev === 'yes' ? 'Disetujui (Ya)' : (prev === 'no' ? 'Dibatalkan (Tidak)' : 'Telah ditentukan');
                await sock.sendMessage(from, { 
                    text: `*Pilihan sudah ditentukan sebelumnya (${prevText}).* Sesi konfirmasi ini telah selesai.` 
                }, { quoted: msg });
                return;
            }

            let session = null;
            if (token && global._gcSessions.has(token)) {
                session = global._gcSessions.get(token);
            }
            if (!session && token) {
                for (const s of global._gcSessions.values()) {
                    if (s && s.token === token) {
                        session = s;
                        break;
                    }
                }
            }
            if (!session) {
                session = global._gcSessions.get(from) || (senderPhone && global._gcSessions.get(senderPhone));
            }

            if (!session) {
                await sock.sendMessage(from, { text: '*Sesi konfirmasi tidak ditemukan atau telah selesai.*' }, { quoted: msg });
                return;
            }

            // Tandai token hangus permanen & simpan keputusan pertama
            if (session.token) {
                global._gcConsumedTokens.add(session.token);
                global._gcConsumedDecisions.set(session.token, choice);
                if (global._gcConsumedTokens.size > 500) {
                    const first = global._gcConsumedTokens.values().next().value;
                    if (first) {
                        global._gcConsumedTokens.delete(first);
                        global._gcConsumedDecisions.delete(first);
                    }
                }
            }

            // Hapus SEMUA entri di Map yang merujuk ke token atau grup ini
            for (const [k, v] of global._gcSessions.entries()) {
                if (v && (v.token === session.token || v.groupId === session.groupId)) {
                    global._gcSessions.delete(k);
                }
            }

            if (Date.now() > session.expiresAt) {
                await sock.sendMessage(from, { text: '*Sesi konfirmasi telah kadaluarsa.* Silakan ulangi perintah *.gc trust*.' }, { quoted: msg });
                return;
            }

            if (choice === 'no' || choice === 'tidak' || choice === 'batal') {
                await sock.sendMessage(from, { text: '*Pemberian hak akses dibatalkan.*' }, { quoted: msg });
                return;
            }

            const cmdsToApply = session.isAll
                ? ['-all']
                : (Array.isArray(session.commands) && session.commands.length ? session.commands : [session.command]);

            for (const cmd of cmdsToApply) {
                trustCommand(session.groupId, {
                    targetType: session.targetType,
                    targetJid: session.targetJid,
                    targetPhone: session.targetPhone,
                    command: cmd,
                    groupName: session.groupName
                });
            }

            if (session.isAll) {
                try {
                    const { setAutoLeave } = require('../../lib/autoLeaveManager');
                    setAutoLeave(session.groupId, false, session.groupName, 'gc_trust_all');
                } catch (_) {}
            }

            const targetDisplay = session.targetType === 'user' ? `@${session.targetPhone}` : 'Seluruh Member Grup';
            const cmdDisplay = session.isAll ? 'Semua Command (-all)' : cmdsToApply.map(c => formatCmdDisplay(c)).join(', ');
            const extraAutoLeave = session.isAll ? '\nAuto-Leave: 🔴 Nonaktif (Bot Stay Selamanya)' : '';

            const textSuccess = `*Hak Akses Berhasil Diberikan*

Target: ${targetDisplay}
Command: ${cmdDisplay}
Grup: ${session.groupName}
Status: Aktif${extraAutoLeave}`;

            await sock.sendMessage(from, {
                text: textSuccess,
                mentions: session.targetType === 'user' && session.targetJid ? [session.targetJid] : []
            }, { quoted: msg });
            return;
        }

        // ── MENU UTAMA & INFO STATUS GRUP (.gc) ──
        if (!action || (action !== 'trust' && action !== 'untrust' && action !== 'list')) {
            const groupAll = currentData.group?.all;
            const groupCmds = currentData.group?.commands || [];
            
            let groupStatusText = 'Terkunci (Hanya Owner)';
            if (groupAll) {
                groupStatusText = 'Semua Command (-all)';
            } else if (groupCmds.length > 0) {
                groupStatusText = groupCmds.map(c => formatCmdDisplay(c)).join(', ');
            }

            let usersText = 'Tidak ada';
            const userEntries = Object.entries(currentData.users || {});
            if (userEntries.length > 0) {
                usersText = userEntries.map(([jid, cfg]) => {
                    const phone = cfg.phone || jid.split('@')[0];
                    const perm = cfg.all ? 'Semua Command (-all)' : (cfg.commands.map(c => formatCmdDisplay(c)).join(', ') || '-');
                    return `• @${phone}: ${perm}`;
                }).join('\n');
            }

            const mentions = userEntries.map(([jid]) => jid.includes('@') ? jid : `${jid}@s.whatsapp.net`);

            const menu = `*Status Akses Grup*
Grup: ${groupName || from}

*Akses Grup:*
${groupStatusText}

*Akses Khusus Member:*
${usersText}

*Format Perintah:*
• .gc trust <cmd> (reply pesan target)
• .gc trust @tag <cmd>
• .gc trust <cmd1>,<cmd2> -all (banyak command sekaligus)
• .gc trust -all (buka semua command di grup)
• .gc untrust <cmd1>,<cmd2> (reply / tag target)
• .gc untrust <cmd> -all (cabut dari seluruh grup)
• .gc untrust -all (kunci kembali seluruh grup)
• .gc list (lihat daftar izin)`;

            await sock.sendMessage(from, { text: menu, mentions }, { quoted: msg });
            return;
        }

        // ── LIST IZIN (.gc list) ──
        if (action === 'list') {
            const groupAll = currentData.group?.all;
            const groupCmds = currentData.group?.commands || [];
            const userEntries = Object.entries(currentData.users || {});

            let res = `*Daftar Izin Aktif*\nGrup: ${groupName || from}\n\n`;
            res += `*Akses Seluruh Grup:*\n${groupAll ? 'Semua Command (-all)' : (groupCmds.length ? groupCmds.map(c => formatCmdDisplay(c)).join(', ') : 'Terkunci')}\n\n`;
            
            if (userEntries.length > 0) {
                res += `*Akses Khusus Pengguna:*\n`;
                userEntries.forEach(([jid, cfg], idx) => {
                    const phone = cfg.phone || jid.split('@')[0];
                    const perm = cfg.all ? 'Semua Command (-all)' : cfg.commands.map(c => formatCmdDisplay(c)).join(', ');
                    res += `${idx + 1}. @${phone}: ${perm}\n`;
                });
            } else {
                res += `*Akses Khusus Pengguna:*\nBelum ada izin khusus pengguna.`;
            }

            const mentions = userEntries.map(([jid]) => jid.includes('@') ? jid : `${jid}@s.whatsapp.net`);
            await sock.sendMessage(from, { text: res, mentions }, { quoted: msg });
            return;
        }

        // ── UNTRUST (PENCABUTAN IZIN) ──
        if (action === 'untrust') {
            const { targetType, targetJid, targetPhone, commandArg, commands: cmdList } = resolveTarget(msg, args);

            if (!targetType) {
                await sock.sendMessage(from, {
                    text: `*Target Tidak Valid*

• Untuk mencabut izin dari seluruh grup, gunakan flag *-all*:
  .gc untrust <cmd> -all
  .gc untrust .s,.tourl -all
  .gc untrust -all

• Untuk perorangan, reply pesan atau tag:
  .gc untrust <cmd> (reply)
  .gc untrust @user .s,.tourl`
                }, { quoted: msg });
                return;
            }

            const isAll = !cmdList.length || cmdList.some(c => c === '-all' || c === 'all');
            if (cmdList.includes('$$')) {
                return;
            }

            if (!isAll) {
                const invalidCmds = [];
                for (const cleanTargetUntrust of cmdList) {
                    const cmdInfo = getBotCommandInfo(cleanTargetUntrust);
                    const isSpecialTrustable = TRUSTABLE_SPECIAL_COMMANDS.has(cleanTargetUntrust);
                    const checkList = [cleanTargetUntrust];
                    if (['crm', '→', '➡️', '➡'].includes(cleanTargetUntrust)) checkList.push('crm', '→', '➡️', '➡');
                    if (['addnode', 'adn', '↑', '⬆️', '⬆'].includes(cleanTargetUntrust)) checkList.push('addnode', 'adn', '↑', '⬆️', '⬆');
                    if (['insp', 'ins', '←', '⬅️', '⬅'].includes(cleanTargetUntrust)) checkList.push('insp', 'ins', '←', '⬅️', '⬅');
                    if (['runcrm', '$'].includes(cleanTargetUntrust)) checkList.push('runcrm', '$');

                    const isStoredInGroup = (currentData.group?.commands || []).some(c => checkList.includes(String(c).toLowerCase().replace(/^\./, '')));
                    const isStoredInUsers = Object.values(currentData.users || {}).some(u => (u.commands || []).some(c => checkList.includes(String(c).toLowerCase().replace(/^\./, ''))));
                    if (!cmdInfo.exists && !isSpecialTrustable && !isStoredInGroup && !isStoredInUsers) {
                        invalidCmds.push(cleanTargetUntrust);
                    }
                }
                if (invalidCmds.length > 0) {
                    await sock.sendMessage(from, {
                        text: `*Command Tidak Ditemukan*\n\nCommand ${invalidCmds.map(c => formatCmdDisplay(c)).join(', ')} tidak terdaftar di dalam bot atau daftar izin grup.`
                    }, { quoted: msg });
                    return;
                }
            }

            const cmdsToUntrust = isAll ? ['-all'] : cmdList;
            for (const cmd of cmdsToUntrust) {
                untrustCommand(from, {
                    targetType,
                    targetJid,
                    targetPhone,
                    command: cmd
                });
            }

            const targetDisplay = targetType === 'user' ? `@${targetPhone}` : 'Seluruh Member Grup';
            const cmdDisplay = isAll ? 'Semua Command (-all)' : cmdsToUntrust.map(c => formatCmdDisplay(c)).join(', ');

            await sock.sendMessage(from, {
                text: `*Hak Akses Berhasil Dicabut*

Target: ${targetDisplay}
Command: ${cmdDisplay}
Grup: ${groupName || from}
Status: Dinonaktifkan`,
                mentions: targetType === 'user' && targetJid ? [targetJid] : []
            }, { quoted: msg });
            return;
        }

        // ── TRUST (PEMBERIAN IZIN - DENGAN TOMBOL HORIZONTAL MENYAMPING) ──
        if (action === 'trust') {
            const { targetType, targetJid, targetPhone, commandArg, commands: cmdList } = resolveTarget(msg, args);

            if (!targetType) {
                await sock.sendMessage(from, {
                    text: `*Target Belum Ditentukan*

• Untuk memberikan izin ke seluruh grup, gunakan flag *-all*:
  .gc trust <cmd> -all
  .gc trust .s,.tourl -all
  .gc trust -all

• Untuk satu orang, reply pesan atau tag:
  .gc trust <cmd> (sambil reply)
  .gc trust @user .s,.tourl`
                }, { quoted: msg });
                return;
            }

            if (!cmdList.length) {
                await sock.sendMessage(from, {
                    text: `*Command Belum Ditentukan*

Contoh penggunaan:
• .gc trust s -all
• .gc trust .s,.tourl -all
• .gc trust s (sambil reply pesan target)
• .gc trust @user .s,.tourl
• .gc trust -all`
                }, { quoted: msg });
                return;
            }

            const isAll = cmdList.some(c => c === '-all' || c === 'all');

            // Diamkan $$ sepenuhnya: jangan kirim pesan apapun
            if (cmdList.includes('$$')) {
                return;
            }

            // Validasi keberadaan setiap command pada bot & larang command ownerOnly
            if (!isAll) {
                const notFound = [];
                const ownerBlocked = [];
                for (const cleanTarget of cmdList) {
                    const cmdInfo = getBotCommandInfo(cleanTarget);
                    const isSpecialTrustable = TRUSTABLE_SPECIAL_COMMANDS.has(cleanTarget);
                    if (!cmdInfo.exists && !isSpecialTrustable) {
                        notFound.push(cleanTarget);
                    } else if (cmdInfo.ownerOnly && !isSpecialTrustable) {
                        ownerBlocked.push(cleanTarget);
                    }
                }
                if (notFound.length > 0) {
                    await sock.sendMessage(from, {
                        text: `*Command Tidak Ditemukan*\n\nCommand ${notFound.map(c => formatCmdDisplay(c)).join(', ')} tidak terdaftar di dalam bot. Pastikan nama command sesuai dengan fitur yang tersedia.`
                    }, { quoted: msg });
                    return;
                }

                if (ownerBlocked.length > 0) {
                    await sock.sendMessage(from, {
                        text: `*Command Tidak Dapat Diizinkan*\n\nCommand ${ownerBlocked.map(c => formatCmdDisplay(c)).join(', ')} merupakan fitur khusus Owner dan tidak dapat dibagikan kepada pengguna lain.`
                    }, { quoted: msg });
                    return;
                }
            }
            const targetDisplay = targetType === 'user' ? `@${targetPhone}` : 'Seluruh Member Grup';
            const cmdDisplay = isAll ? 'Semua Command (-all)' : cmdList.map(c => formatCmdDisplay(c)).join(', ');
            const token = Math.random().toString(36).substring(7);

            // Simpan sesi konfirmasi (berlaku 60 detik)
            const sessionData = {
                token,
                groupId: from,
                groupName: groupName || from,
                targetType,
                targetJid,
                targetPhone,
                senderPhone,
                command: isAll ? '-all' : cmdList[0],
                commands: isAll ? ['-all'] : cmdList,
                isAll,
                expiresAt: Date.now() + 60000
            };

            global._gcSessions.set(token, sessionData);
            global._gcSessions.set(from, sessionData);
            if (senderPhone) global._gcSessions.set(senderPhone, sessionData);

            const promptBody = `Target: ${targetDisplay}\nCommand: ${cmdDisplay}\nGrup: ${groupName || from}`;

            try {
                // Layout tombol horizontal / menyamping sesuai format nativeFlow mixed di grup Test 21363
                await sock.relayMessage(from, {
                    interactiveMessage: {
                        header: {
                            title: "Konfirmasi Hak Akses"
                        },
                        body: {
                            text: promptBody
                        },
                        footer: {
                            text: "Khusus Owner • Batas waktu 60 detik"
                        },
                        nativeFlowMessage: {
                            buttons: [
                                {
                                    name: "" // placeholder wajib untuk layout horizontal menyamping
                                },
                                {
                                    name: "quick_reply",
                                    buttonParamsJson: JSON.stringify({
                                        display_text: "✅ Ya",
                                        id: `.gc confirm yes ${token}`
                                    })
                                },
                                {
                                    name: "quick_reply",
                                    buttonParamsJson: JSON.stringify({
                                        display_text: "❌ Tidak",
                                        id: `.gc confirm no ${token}`
                                    })
                                }
                            ],
                            messageParamsJson: "{}"
                        },
                        contextInfo: {
                            forwardingScore: 1,
                            isForwarded: true,
                            forwardOrigin: 0,
                            mentionedJid: targetType === 'user' && targetJid ? [targetJid] : []
                        }
                    },
                    messageContextInfo: {
                        messageSecret: crypto.randomBytes(32)
                    }
                }, {
                    additionalNodes: [
                        {
                            tag: "biz",
                            attrs: {},
                            content: [
                                {
                                    tag: "interactive",
                                    attrs: {
                                        type: "native_flow",
                                        v: "1"
                                    },
                                    content: [
                                        {
                                            tag: "native_flow",
                                            attrs: {
                                                name: "mixed"
                                            }
                                        }
                                    ]
                                }
                            ]
                        }
                    ]
                });
            } catch (errRelay) {
                console.error('[GC] Gagal kirim tombol horizontal, fallback ke text:', errRelay.message);
                await sock.sendMessage(from, {
                    text: `*Konfirmasi Hak Akses*\n\n${promptBody}\n\n_Khusus Owner • Batas waktu 60 detik_`,
                    mentions: targetType === 'user' && targetJid ? [targetJid] : []
                }, { quoted: msg });
            }
        }
    },

    /**
     * Intercept balasan teks ya / tidak dari Owner untuk konfirmasi sesi .gc
     */
    async handleReply({ sock, from, sender, text, msg, isOwner, senderPhone }) {
        if (!isOwner) return false;
        if (!global._gcSessions || !global._gcSessions.size) return false;

        const raw = String(text || '').trim().toLowerCase();
        const clean = raw.replace(/^[.!\/#]/, '').trim();
        const isYes = ['ya', 'yes', 'y', 'iya', 'ok', 'oke', '1', 'setuju', 'izinkan', '✅ ya', '✅'].includes(clean) || clean === 'ya' || clean === 'yes';
        const isNo = ['tidak', 'no', 'n', 'batal', 'cancel', 'ga', 'gak', '2', 'tolak', '❌ tidak', '❌'].includes(clean) || clean === 'tidak' || clean === 'no';

        if (!isYes && !isNo) return false;

        let session = null;
        if (from && global._gcSessions.has(from)) {
            session = global._gcSessions.get(from);
        }
        if (!session && from) {
            for (const sess of global._gcSessions.values()) {
                if (sess && (sess.groupId === from || sess.from === from)) {
                    session = sess;
                    break;
                }
            }
        }
        if (!session && senderPhone) {
            session = global._gcSessions.get(senderPhone);
        }
        if (!session && sender) {
            const cleanSender = String(sender || '').split('@')[0].split(':')[0];
            for (const sess of global._gcSessions.values()) {
                if (sess && sess.senderPhone && (sess.senderPhone === cleanSender || sess.senderPhone === sender)) {
                    session = sess;
                    break;
                }
            }
        }
        if (!session && global._gcSessions.size === 1) {
            session = global._gcSessions.values().next().value;
        }

        if (!session) return false;

        // HANYA BISA MEMILIH 1 KALI: tandai token hangus dan hapus semua entri sesi
        if (session.token) {
            global._gcConsumedTokens.add(session.token);
            global._gcConsumedDecisions.set(session.token, isYes ? 'yes' : 'no');
            if (global._gcConsumedTokens.size > 500) {
                const first = global._gcConsumedTokens.values().next().value;
                if (first) {
                    global._gcConsumedTokens.delete(first);
                    global._gcConsumedDecisions.delete(first);
                }
            }
        }

        for (const [k, v] of global._gcSessions.entries()) {
            if (v && (v.token === session.token || v.groupId === session.groupId)) {
                global._gcSessions.delete(k);
            }
        }

        if (Date.now() > session.expiresAt) {
            await sock.sendMessage(from, { text: '*Sesi konfirmasi telah kadaluarsa.* Silakan ulangi perintah *.gc trust*.' }, { quoted: msg });
            return true;
        }

        if (isNo) {
            await sock.sendMessage(from, { text: '*Pemberian hak akses dibatalkan.*' }, { quoted: msg });
            return true;
        }

        // Eksekusi pemberian izin
        const cmdsToApply = session.isAll
            ? ['-all']
            : (Array.isArray(session.commands) && session.commands.length ? session.commands : [session.command]);

        for (const cmd of cmdsToApply) {
            trustCommand(session.groupId, {
                targetType: session.targetType,
                targetJid: session.targetJid,
                targetPhone: session.targetPhone,
                command: cmd,
                groupName: session.groupName
            });
        }

        const targetDisplay = session.targetType === 'user' ? `@${session.targetPhone}` : 'Seluruh Member Grup';
        const cmdDisplay = session.isAll ? 'Semua Command (-all)' : cmdsToApply.map(c => formatCmdDisplay(c)).join(', ');

        const successText = `*Hak Akses Berhasil Diberikan*

Target: ${targetDisplay}
Command: ${cmdDisplay}
Grup: ${session.groupName}
Status: Aktif`;

        await sock.sendMessage(from, {
            text: successText,
            mentions: session.targetType === 'user' && session.targetJid ? [session.targetJid] : []
        }, { quoted: msg });

        return true;
    },
    getBotCommandInfo
};

