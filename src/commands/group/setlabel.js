'use strict';

const MAX_LABEL_LEN = 30;
const BATCH_DELAY_MS = 1000;

/**
 * Send GROUP_MEMBER_LABEL_CHANGE (protocolMessage type 30) to a group.
 * Deletes the label when label is empty and showAdminBadge is false.
 */
async function applyMemberLabel(sock, groupJid, { label = '', showAdminBadge = true } = {}) {
    const cleanLabel = String(label || '').trim().slice(0, MAX_LABEL_LEN);
    const badge = Boolean(showAdminBadge);
    const isDelete = !cleanLabel && !badge;

    return sock.relayMessage(groupJid, {
        protocolMessage: {
            type: 30,
            memberLabel: {
                label: cleanLabel,
                labelTimestamp: Math.floor(Date.now() / 1000),
                showAdminBadge: badge,
            },
        },
    }, {
        additionalNodes: [
            {
                tag: 'meta',
                attrs: {
                    tag_reason: isDelete ? 'user_delete' : 'user_update',
                    appdata: 'member_tag',
                },
                content: undefined,
            },
        ],
        skipAntiCrm: true,
        _antiCrmBypass: true,
    });
}

function buildUsage(usedPrefix = '.') {
    return (
        `*SET LABEL GRUP (Member Tag & Admin Badge)*\n\n` +
        `• \`${usedPrefix}setlabel <teks>\` — Pasang label + badge Admin di grup ini\n` +
        `• \`${usedPrefix}setlabel <teks> -all\` — Pasang ke semua grup\n` +
        `• \`${usedPrefix}setlabel <teks> -nobadge\` — Pasang label tanpa badge Admin\n` +
        `• \`${usedPrefix}setlabel -badge\` — Badge emas Admin saja (tanpa teks)\n` +
        `• \`${usedPrefix}setlabel del\` / \`del -all\` — Hapus label\n\n` +
        `_Catatan: maksimal ${MAX_LABEL_LEN} karakter._`
    );
}

function parseSetLabelArgs(args = []) {
    let applyAll = false;
    let showAdminBadge = true;
    let badgeOnly = false;
    let isDelete = false;
    const textParts = [];

    for (const raw of args) {
        const lower = String(raw || '').toLowerCase();
        if (['-all', '--all', 'all'].includes(lower)) {
            applyAll = true;
            continue;
        }
        if (['-nobadge', '--nobadge', '-no-badge', '--no-badge'].includes(lower)) {
            showAdminBadge = false;
            continue;
        }
        if (['-badge', '--badge', 'badgeonly'].includes(lower)) {
            badgeOnly = true;
            showAdminBadge = true;
            continue;
        }
        textParts.push(raw);
    }

    const joined = textParts.join(' ').trim();
    if (['del', 'delete', 'hapus', 'off', 'clear', 'rm'].includes(joined.toLowerCase())) {
        isDelete = true;
        showAdminBadge = false;
    }

    return {
        applyAll,
        showAdminBadge,
        badgeOnly,
        isDelete,
        label: isDelete || badgeOnly ? '' : joined,
    };
}

module.exports = {
    name: 'setlabel',
    aliases: ['memberlabel', 'settag', 'badge'],
    description: 'Pasang atau hapus Member Label & Admin Badge bot di grup',
    category: 'group',
    ownerOnly: true,
    applyMemberLabel,
    parseSetLabelArgs,
    async execute({ sock, from, msg, args = [], usedPrefix = '.', isGroup, isOwner }) {
        if (!isOwner) {
            return sock.sendMessage(from, { text: 'Khusus Owner.' }, { quoted: msg });
        }

        const first = String(args[0] || '').toLowerCase();
        if (!args.length || ['-h', '--help', 'help'].includes(first)) {
            return sock.sendMessage(from, { text: buildUsage(usedPrefix) }, { quoted: msg });
        }

        const parsed = parseSetLabelArgs(args);

        if (!parsed.isDelete && !parsed.badgeOnly && !parsed.label) {
            return sock.sendMessage(from, { text: buildUsage(usedPrefix) }, { quoted: msg });
        }

        if (parsed.label.length > MAX_LABEL_LEN) {
            return sock.sendMessage(from, {
                text: `Label terlalu panjang (${parsed.label.length}/${MAX_LABEL_LEN} karakter).`,
            }, { quoted: msg });
        }

        if (!parsed.applyAll) {
            if (!isGroup) {
                return sock.sendMessage(from, {
                    text: `Jalankan di dalam grup, atau tambah \`-all\` untuk semua grup.\nContoh: \`${usedPrefix}setlabel xezz.dev -all\``,
                }, { quoted: msg });
            }
            try {
                const relayId = await applyMemberLabel(sock, from, {
                    label: parsed.label,
                    showAdminBadge: parsed.showAdminBadge,
                });
                const desc = parsed.isDelete
                    ? 'Label dihapus'
                    : (parsed.badgeOnly
                        ? 'Badge Admin dipasang (tanpa teks)'
                        : `Label \`${parsed.label}\` dipasang (showAdminBadge: ${parsed.showAdminBadge})`);
                return sock.sendMessage(from, {
                    text: `✅ ${desc}\nID: \`${relayId || '-'}\``,
                }, { quoted: msg });
            } catch (e) {
                return sock.sendMessage(from, {
                    text: `❌ Gagal set label: ${e?.message || e}`,
                }, { quoted: msg });
            }
        }

        try {
            const groups = await sock.groupFetchAllParticipating();
            const list = Object.values(groups || {});
            let ok = 0;
            let skipped = 0;
            const failed = [];

            for (let i = 0; i < list.length; i++) {
                const g = list[i];
                if (g.isCommunity || g.isCommunityAnnounce) {
                    skipped++;
                    continue;
                }
                try {
                    await applyMemberLabel(sock, g.id, {
                        label: parsed.label,
                        showAdminBadge: parsed.showAdminBadge,
                    });
                    ok++;
                } catch (err) {
                    failed.push(`${g.subject || g.id}: ${err?.message || err}`);
                }
                if (i < list.length - 1) {
                    await new Promise((r) => setTimeout(r, BATCH_DELAY_MS));
                }
            }

            const modeText = parsed.isDelete
                ? 'Hapus label'
                : (parsed.badgeOnly
                    ? 'Badge Admin saja'
                    : `Label \`${parsed.label}\` (badge: ${parsed.showAdminBadge})`);
            const lines = [
                `✅ *${modeText}* selesai untuk semua grup.`,
                `• Berhasil : ${ok}/${list.length}`,
            ];
            if (skipped > 0) lines.push(`• Dilewati : ${skipped} (community)`);
            if (failed.length > 0) {
                lines.push(`• Gagal (${failed.length}):`);
                for (const f of failed.slice(0, 5)) lines.push(`  - ${f}`);
            }
            return sock.sendMessage(from, { text: lines.join('\n') }, { quoted: msg });
        } catch (e) {
            return sock.sendMessage(from, {
                text: `❌ Gagal mengambil daftar grup: ${e?.message || e}`,
            }, { quoted: msg });
        }
    },
};
