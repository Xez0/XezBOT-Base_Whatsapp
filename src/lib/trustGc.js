const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, '../../data/trusted_gc.json');
let trustedGroups = [];

try {
    if (fs.existsSync(filePath)) {
        trustedGroups = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    } else {
        const dataDir = path.dirname(filePath);
        if (!fs.existsSync(dataDir)) {
            fs.mkdirSync(dataDir, { recursive: true });
        }
        fs.writeFileSync(filePath, JSON.stringify(trustedGroups, null, 2), 'utf8');
    }
} catch (err) {
    console.error('Error loading trusted_gc.json:', err);
}

function save() {
    try {
        fs.writeFileSync(filePath, JSON.stringify(trustedGroups, null, 2), 'utf8');
    } catch (err) {
        console.error('Error saving trusted_gc.json:', err);
    }
}

function isTrustedGc(jid) {
    if (!jid) return false;
    return trustedGroups.includes(jid);
}

function addTrustedGc(jid) {
    if (!jid || isTrustedGc(jid)) return false;
    trustedGroups.push(jid);
    save();
    return true;
}

function removeTrustedGc(jid) {
    if (!jid || !isTrustedGc(jid)) return false;
    trustedGroups = trustedGroups.filter(id => id !== jid);
    save();
    return true;
}

function getTrustedGcList() {
    return [...trustedGroups];
}

module.exports = {
    isTrustedGc,
    addTrustedGc,
    removeTrustedGc,
    getTrustedGcList
};
