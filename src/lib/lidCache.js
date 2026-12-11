const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, '../../data/lid_mappings.json');
let lidMappings = {};

try {
    if (fs.existsSync(filePath)) {
        lidMappings = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    } else {
        const dataDir = path.dirname(filePath);
        if (!fs.existsSync(dataDir)) {
            fs.mkdirSync(dataDir, { recursive: true });
        }
        fs.writeFileSync(filePath, JSON.stringify(lidMappings, null, 2), 'utf8');
    }
} catch (err) {
    console.error('Error loading lid_mappings.json:', err);
}

function save() {
    try {
        fs.writeFileSync(filePath, JSON.stringify(lidMappings, null, 2), 'utf8');
    } catch (err) {
        console.error('Error saving lid_mappings.json:', err);
    }
}

const cleanJid = (jid) => {
    if (!jid) return '';
    const parts = jid.split('@');
    if (parts.length < 2) return jid;
    const localPart = parts[0].split(':')[0];
    return `${localPart}@${parts[1]}`;
};

function saveLidMapping(lid, pn) {
    if (!lid || !pn) return;
    const cleanedLid = cleanJid(lid).toLowerCase();
    const cleanedPn = cleanJid(pn).toLowerCase();
    if (cleanedLid.endsWith('@lid') && cleanedPn.endsWith('@s.whatsapp.net')) {
        if (lidMappings[cleanedLid] !== cleanedPn) {
            lidMappings[cleanedLid] = cleanedPn;
            save();
        }
    }
}

function getPnForLid(lid) {
    if (!lid) return null;
    const cleanedLid = cleanJid(lid).toLowerCase();
    return lidMappings[cleanedLid] || null;
}

function getLidForPn(pn) {
    if (!pn) return null;
    const cleanedPn = cleanJid(pn).toLowerCase();
    const pnLocal = cleanedPn.split('@')[0];
    for (const [lid, mappedPn] of Object.entries(lidMappings)) {
        if (mappedPn === cleanedPn || mappedPn.split('@')[0] === pnLocal) {
            return lid;
        }
    }
    return null;
}

module.exports = {
    saveLidMapping,
    getPnForLid,
    getLidForPn
};
