const fs = require('fs');
const path = require('path');

module.exports = {
    name: 'cm',
    aliases: ['censormessage', 'censor'],
    description: 'Censor Message: Kirim pesan yang tidak bisa dibaca oleh orang yang di-reply atau di-tag',
    async execute({ sock, from, msg, isGroup, args }) {

        let destinationJid = from;
        let textArgs = args.join(' ');

        // Parse -gc option
        const gcMatch = textArgs.match(/-gc\s+([^\s]+)/);
        if (gcMatch) {
            destinationJid = gcMatch[1];
            if (!destinationJid.includes('@')) destinationJid += '@g.us';
            textArgs = textArgs.replace(gcMatch[0], '').trim();
        }

        const quoted = msg.message?.extendedTextMessage?.contextInfo;
        let targetJids = [];

        // Parse -target option
        const targetMatch = textArgs.match(/-(?:target|t)\s+([^\s]+)/);
        if (targetMatch) {
            const rawTargets = targetMatch[1].split(',');
            for (let t of rawTargets) {
                if (t.trim()) {
                    let jid = t.trim();
                    if (!jid.includes('@')) jid += '@s.whatsapp.net';
                    targetJids.push(jid);
                }
            }
            textArgs = textArgs.replace(targetMatch[0], '').trim();
        }

        if (targetJids.length === 0) {
            // Cek dari reply
            if (quoted && quoted.participant) {
                targetJids.push(quoted.participant);
            } 
            // Cek dari tag/mention
            else if (quoted && quoted.mentionedJid && quoted.mentionedJid.length > 0) {
                targetJids.push(...quoted.mentionedJid);
            }
        }

        if (targetJids.length === 0) {
            // Fallback: cari manual dari teks jika mention tidak terbaca oleh WhatsApp
            const tagMatch = textArgs.match(/@(\d+)/g);
            if (tagMatch) {
                for (const tm of tagMatch) {
                    targetJids.push(tm.replace('@', '') + '@s.whatsapp.net');
                    textArgs = textArgs.replace(tm, '').trim();
                }
            }
        }

        // Sisa teks sebagai pesan rahasia (hapus sisa tag @nomor/LID jika ada)
        let text = textArgs.replace(/@\d+/g, '').trim();
        if (!text) text = 'XezBOT';
        
        if (targetJids.length === 0 && !isGroup && destinationJid === from) {
            targetJids.push(from);
        }

        if (targetJids.length === 0) {
            return await sock.sendMessage(from, { text: 'Gagal: Anda harus menyertakan -target/-t <nomor>, me-reply, atau men-tag target!' });
        }

        const { jidNormalizedUser } = require('@whiskeysockets/baileys');
        const excludes = [];
        
        for (const tJid of targetJids) {
            excludes.push(jidNormalizedUser(tJid));
            const tLid = await sock.signalRepository.lidMapping.getLIDForPN(tJid);
            if (tLid) excludes.push(jidNormalizedUser(tLid));
            
            try {
                const tPn = await sock.signalRepository.lidMapping.getPNForLID(tJid);
                if (tPn) excludes.push(jidNormalizedUser(tPn));
            } catch (e) {
                // Abaikan jika tidak didukung
            }
        }
        
        console.log(`[CM] Daftar Excludes:`, excludes);
        
        // Hapus cache sender-key secara fisik tanpa restart
        const sessionPath = path.resolve(process.cwd(), global.sessionName || 'auth_session');
        
        try {
            if (fs.existsSync(sessionPath)) {
                const files = fs.readdirSync(sessionPath);
                let deletedCount = 0;
                const keysToClear = { 'sender-key': {}, 'sender-key-memory': {} };
                
                for (const file of files) {
                    if (file.includes('sender-key') && file.includes(destinationJid)) {
                        const isMemory = file.startsWith('sender-key-memory-');
                        const category = isMemory ? 'sender-key-memory' : 'sender-key';
                        const idStr = file.replace(category + '-', '').replace('.json', '');
                        
                        // Baileys 'fixFileName' replaces ':' with '-' when saving to disk.
                        // We must reconstruct the original '::' for the in-memory cache to hit the correct slot!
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
                    console.log(`[CM] Berhasil menghapus dan mereset ${deletedCount} file/cache memory sender-key untuk grup ${destinationJid} tanpa restart!`);
                } else if (deletedCount > 0) {
                    console.log(`[CM] Berhasil menghapus ${deletedCount} file secara fisik, tapi sock.authState tidak tersedia untuk cache memory.`);
                }
            }
        } catch (e) {
            console.log('[CM] Gagal mereset sender-key', e);
        }

        // Daftarkan msgId ke global prankExcludes agar pesan tidak dibocorkan saat target meminta Retry Receipt!
        const { generateMessageID } = require('@whiskeysockets/baileys');
        const msgId = generateMessageID();

        // Keamanan: Tolak penggunaan .cm untuk menge-prank di Private Chat (tanpa -gc target grup)
        // karena mengirim payload cipher rusak di PC terdeteksi sebagai spam/abuse oleh WhatsApp dan memicu Banned.
        if (!isGroup && destinationJid === from) {
            return await sock.sendMessage(from, { text: `⚠️ *DIBLOKIR DEMI KEAMANAN*\n\nFitur .cm tidak dapat digunakan untuk menge-prank Private Chat (Japri).\nWhatsApp mendeteksi trik ini sebagai *abuse/malicious payload* di chat 1-lawan-1 yang dapat menyebabkan nomor bot di-BANNED (seperti yang baru saja terjadi).\n\nSilakan gunakan .cm hanya di dalam Grup, atau gunakan parameter '-gc' untuk menembak ke grup dari Japri.` });
        }

        global.prankExcludes = global.prankExcludes || {};
        global.prankExcludes[msgId] = excludes;

        // Sekarang kita kirim pesan, Baileys akan otomatis membuat Kunci baru karena kuncinya sudah kita hapus dari disk
        try {
            await sock.relayMessage(destinationJid, { conversation: text }, { exclude: excludes, messageId: msgId });
            console.log(`[CM] Pesan rahasia FAST dikirim ke ${destinationJid} (MsgID: ${msgId}), target dikecualikan.`);
            
            if (from !== destinationJid) {
                await sock.sendMessage(from, { text: `✅ Berhasil dikirim ke grup ${destinationJid} secara rahasia.` });
            }
        } catch (err) {
            console.error('[CM] Gagal mengirim pesan rahasia:', err);
            await sock.sendMessage(from, { text: `Gagal mengirim pesan rahasia: ${err.message}` }, { quoted: msg });
        }
    }
}
