module.exports = {
    name: 'infogc',
    ownerOnly: true,
    description: 'Menampilkan informasi detail tentang grup (Khusus Owner)',
    async execute({ sock, from, msg, isGroup, config, isOwner, args, targetGroupId }) {
        if (!isOwner) return;

        // CEK JIKA USER MINTA LIST GC
        if (args && args[0] === '-list') {
            try {
                const groups = await sock.groupFetchAllParticipating();
                const groupList = Object.values(groups).sort((a, b) => {
                    const nameA = a.subject || '';
                    const nameB = b.subject || '';
                    return nameA.localeCompare(nameB, 'id', { sensitivity: 'base' });
                });
                
                if (groupList.length === 0) {
                    await sock.sendMessage(from, { text: '❌ Bot belum bergabung ke grup manapun.' }, { quoted: msg });
                    return;
                }

                let listText = '> 📊 *D A F T A R   G R U P*\n> \u200B\u200Bㅤ\n';
                const groupIds = [];
                
                groupList.forEach((group, index) => {
                    listText += `> ​​*${index + 1}.* ${group.subject || 'Tidak ada nama'}\n`;
                    groupIds.push(group.id);
                });
                
                listText += `> ​​ㅤ\n> \u200B\u200B💡 *Cara cek info:* Reply pesan ini dengan angka (contoh: *1*)`;

                const sentMsg = await sock.sendMessage(from, { text: listText }, { quoted: msg });
                
                // Simpan ke global map
                if (!global.infogcLists) global.infogcLists = new Map();
                global.infogcLists.set(sentMsg.key.id, groupIds);
                
                // Hapus cache setelah 5 menit
                setTimeout(() => {
                    if (global.infogcLists) global.infogcLists.delete(sentMsg.key.id);
                }, 5 * 60 * 1000);

            } catch (err) {
                console.error('InfoGC -list error:', err);
                await sock.sendMessage(from, { text: '❌ Gagal mengambil daftar grup.' });
            }
            return;
        }

        // --- NORMAL INFOGC ---
        const targetJid = targetGroupId || from;

        if (!targetGroupId && !isGroup) {
            await sock.sendMessage(from, { text: '> ❌ *G A G A L*\n> \u200B\u200B_Command ini hanya bisa digunakan di dalam Grup! Atau gunakan .infogc -list di chat pribadi_' }, { quoted: msg });
            return;
        }

        try {
            const groupMetadata = await sock.groupMetadata(targetJid);
            
            const groupName = groupMetadata.subject || 'Tidak ada nama';
            const groupId = groupMetadata.id;
            const ownerId = groupMetadata.owner || 'Tidak diketahui';
            const ownerNumber = ownerId !== 'Tidak diketahui' ? ownerId.split('@')[0] : ownerId;
            const creationDate = groupMetadata.creation ? new Date(groupMetadata.creation * 1000).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }) : 'Tidak diketahui';
            
            const participants = groupMetadata.participants || [];
            const totalMembers = participants.length;
            const admins = participants.filter(p => p.admin === 'admin' || p.admin === 'superadmin');
            const superAdmins = participants.filter(p => p.admin === 'superadmin');
            const botName = config?.botName || 'XezBOT';

            // Fitur Grup
            const isRestrict = groupMetadata.restrict ? '✅ Ya (Hanya Admin yang bisa edit info)' : '❌ Tidak (Semua orang bisa edit info)';
            const isAnnounce = groupMetadata.announce ? '✅ Ya (Hanya Admin yang bisa kirim pesan)' : '❌ Tidak (Semua orang bisa kirim pesan)';
            
            const desc = groupMetadata.desc ? groupMetadata.desc.toString() : 'Tidak ada deskripsi';

            let groupLink = '❌ Tidak tersedia';
            let actualLink = null;
            try {
                const code = await sock.groupInviteCode(targetJid);
                if (code) {
                    actualLink = `https://chat.whatsapp.com/${code}`;
                    groupLink = actualLink;
                }
            } catch (e) {
                groupLink = '❌ (Hanya Admin yang bisa melihat Tautan)';
            }

            let infoText = `*Informasi Grup*

• *Nama:* ${groupName}
• *ID:* ${groupId}
• *Pembuat:* @${ownerNumber}
• *Dibuat Pada:* ${creationDate}
• *Tautan:* ${groupLink}

*Anggota:*
• *Total Member:* ${totalMembers} orang
• *Total Admin:* ${admins.length} orang
• *Super Admin:* ${superAdmins.length} orang

*Pengaturan Grup:*
• *Edit Info:* ${isRestrict}
• *Kirim Pesan:* ${isAnnounce}

*Deskripsi:*
${desc}`;

            const mentions = [];
            if (ownerId !== 'Tidak diketahui') {
                mentions.push(ownerId);
            }

            const { sendButtons } = require('../../lib/interactive');
            const buttons = [
                { type: 'copy', display_text: '📋 Copy ID Grup', copy_code: groupId }
            ];
            
            if (actualLink) {
                buttons.push({ type: 'copy', display_text: '🔗 Copy Link Grup', copy_code: actualLink });
            }

            await sendButtons(sock, from, {
                body: infoText,
                buttons: buttons,
                contextInfo: { mentionedJid: mentions },
                quoted: msg
            });

        } catch (err) {
            console.error('InfoGC error:', err);
            await sock.sendMessage(from, { text: '❌ Gagal mengambil informasi grup. Error: ' + err.message });
        }
    }
};

