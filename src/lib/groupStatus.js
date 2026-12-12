const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, '../../data/group_status.json');
let groupStatuses = {};

try {
    if (fs.existsSync(filePath)) {
        groupStatuses = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    } else {
        const dataDir = path.dirname(filePath);
        if (!fs.existsSync(dataDir)) {
            fs.mkdirSync(dataDir, { recursive: true });
        }
        fs.writeFileSync(filePath, JSON.stringify(groupStatuses, null, 2), 'utf8');
    }
} catch (err) {
    console.error('Error loading group_status.json:', err);
}

function save() {
    try {
        fs.writeFileSync(filePath, JSON.stringify(groupStatuses, null, 2), 'utf8');
    } catch (err) {
        console.error('Error saving group_status.json:', err);
    }
}

function getGroupStatus(jid) {
    if (!jid || !jid.endsWith('@g.us')) return 'active'; // Non-group chats are active by default
    return groupStatuses[jid] || 'inactive';
}

function setGroupStatus(jid, status) {
    if (!jid) return;
    groupStatuses[jid] = status;
    save();
}

function removeGroupStatus(jid) {
    if (!jid) return;
    delete groupStatuses[jid];
    save();
}

module.exports = {
    getGroupStatus,
    setGroupStatus,
    removeGroupStatus
};
