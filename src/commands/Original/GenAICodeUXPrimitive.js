'use strict';

/**
 * GenAICodeUXPrimitive.js — Typename Induk untuk Native Code Block UX
 * Direktori: src/commands/Original/
 * Strict Case: .GenAICodeUXPrimitive
 */

const { AIRich } = require('../../lib/MessageBuilder');

module.exports = {
    name: 'GenAICodeUXPrimitive',
    aliases: [],
    description: 'Typename Induk: GenAICodeUXPrimitive (Official Meta AI Code Block with Language Badge)',
    ownerOnly: false,

    async execute({ sock, from, msg, args = [] }) {
        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'info' || sub === 'help' || sub === 'menu') {
            const menuText = [
                '*GENAI CODE UX PRIMITIVE*',
                'Typename: `GenAICodeUXPrimitive`',
                'Command Induk: `.GenAICodeUXPrimitive`',
                '',
                'Deskripsi:',
                'Komponen blok kode program Meta AI WhatsApp dengan lencana bahasa pemrograman, penomoran baris, dan tombol salin kode bawaan.',
                '',
                '*Daftar Sub-Command / Varian Anak:*',
                '• `.GenAICodeUXPrimitive all` — Kirim seluruh variasi blok kode',
                '• `.GenAICodeUXPrimitive js` — Contoh blok kode JavaScript / Node.js',
                '• `.GenAICodeUXPrimitive python` — Contoh blok kode Python',
                '• `.GenAICodeUXPrimitive rust` — Contoh blok kode sistem Rust',
                '• `.GenAICodeUXPrimitive bash` — Contoh perintah shell / terminal Linux',
                '• `.GenAICodeUXPrimitive cpp` — Contoh algoritma C++',
                '• `.GenAICodeUXPrimitive json` — Contoh payload format JSON',
                '• `.GenAICodeUXPrimitive custom [lang] [code]` — Render kode kustom'
            ].join('\n');

            await sock.sendMessage(from, { react: { text: '💻', key: msg.key } }).catch(() => {});
            return await sock.sendMessage(from, { text: menuText }, { quoted: msg });
        }

        try {
            await sock.sendMessage(from, { react: { text: '⚙️', key: msg.key } }).catch(() => {});

            if (sub === 'all') {
                const rich = new AIRich(sock, { dynamic: false });
                rich.setFooter('GenAICodeUXPrimitive • All Language Blocks');
                rich.addText('*Koleksi Blok Kode Program Meta AI:*\nBerikut adalah contoh rendering native untuk berbagai bahasa pemrograman:');
                rich.addCode({
                    code: 'const { default: makeWASocket } = require("@whiskeysockets/baileys");\nconst sock = makeWASocket({ printQRInTerminal: true });\nsock.ev.on("connection.update", ({ connection }) => console.log("Status:", connection));',
                    language: 'javascript'
                });
                rich.addCode({
                    code: 'import paramiko\nclient = paramiko.SSHClient()\nclient.set_missing_host_key_policy(paramiko.AutoAddPolicy())\nclient.connect("192.0.2.10", username="user")\nprint("Connected to VPS!")',
                    language: 'python'
                });
                rich.addCode({
                    code: 'fn main() {\n    let name = "XezBot";\n    println!("Engine: {}, Status: Active", name);\n}',
                    language: 'rust'
                });
                await rich.send(from, { quoted: msg });
            } else if (sub === 'js' || sub === 'javascript') {
                const rich = new AIRich(sock, { dynamic: false });
                rich.setFooter('GenAICodeUXPrimitive • JavaScript');
                rich.addText('*JavaScript / Node.js Engine:*');
                rich.addCode({
                    code: '// sBPR Atomic Dispatch Pipeline\nconst prepared = await stageBatchesInMemory(devices);\nif (prepared.length > 0) {\n    for (const stanza of prepared) {\n        await sock.sendNode(stanza);\n    }\n}',
                    language: 'javascript'
                });
                await rich.send(from, { quoted: msg });
            } else if (sub === 'python' || sub === 'py') {
                const rich = new AIRich(sock, { dynamic: false });
                rich.setFooter('GenAICodeUXPrimitive • Python');
                rich.addText('*Python Automation Script:*');
                rich.addCode({
                    code: 'def verify_signature(proofs, public_key):\n    for proof in proofs:\n        if crypto.verify(proof.sig, proof.data, public_key):\n            return True\n    return False',
                    language: 'python'
                });
                await rich.send(from, { quoted: msg });
            } else if (sub === 'rust' || sub === 'rs') {
                const rich = new AIRich(sock, { dynamic: false });
                rich.setFooter('GenAICodeUXPrimitive • Rust');
                rich.addText('*Rust Systems Architecture:*');
                rich.addCode({
                    code: 'pub struct SignalMessage {\n    pub ciphertext: Vec<u8>,\n    pub message_type: u32,\n}\n\nimpl SignalMessage {\n    pub fn decrypt(&self) -> Result<String, Error> {\n        Ok("Decrypted".to_string())\n    }\n}',
                    language: 'rust'
                });
                await rich.send(from, { quoted: msg });
            } else if (sub === 'bash' || sub === 'sh') {
                const rich = new AIRich(sock, { dynamic: false });
                rich.setFooter('GenAICodeUXPrimitive • Bash Shell');
                rich.addText('*Linux Server Management:*');
                rich.addCode({
                    code: '#!/bin/bash\npm2 restart userbot userbot-2\npm2 status\ntail -f /home/user/userbot/logs/output.log',
                    language: 'bash'
                });
                await rich.send(from, { quoted: msg });
            } else if (sub === 'cpp' || sub === 'c++') {
                const rich = new AIRich(sock, { dynamic: false });
                rich.setFooter('GenAICodeUXPrimitive • C++');
                rich.addText('*C++ High-Performance Routine:*');
                rich.addCode({
                    code: '#include <iostream>\n#include <vector>\n\nint main() {\n    std::vector<std::string> devices = {"Device1", "Device2"};\n    for (const auto& dev : devices) {\n        std::cout << "Encrypted: " << dev << std::endl;\n    }\n    return 0;\n}',
                    language: 'cpp'
                });
                await rich.send(from, { quoted: msg });
            } else if (sub === 'json') {
                const rich = new AIRich(sock, { dynamic: false });
                rich.setFooter('GenAICodeUXPrimitive • JSON');
                rich.addText('*JSON Schema Payload:*');
                rich.addCode({
                    code: '{\n  "__typename": "GenAICodeUXPrimitive",\n  "language": "javascript",\n  "status": "active",\n  "verified": true\n}',
                    language: 'json'
                });
                await rich.send(from, { quoted: msg });
            } else if (sub === 'custom') {
                const lang = args[1] || 'javascript';
                const codeContent = args.slice(2).join(' ') || '// Custom code sample';
                const rich = new AIRich(sock, { dynamic: false });
                rich.setFooter(`GenAICodeUXPrimitive • ${lang}`);
                rich.addCode({ code: codeContent, language: lang });
                await rich.send(from, { quoted: msg });
            } else {
                const rich = new AIRich(sock, { dynamic: false });
                rich.setFooter('GenAICodeUXPrimitive • Sample');
                rich.addText(`*Contoh Blok Kode (\`${sub}\`):*`);
                rich.addCode({
                    code: `console.log("Menjalankan sub-command ${sub} pada GenAICodeUXPrimitive");`,
                    language: 'javascript'
                });
                await rich.send(from, { quoted: msg });
            }
        } catch (err) {
            console.error('[GenAICodeUXPrimitive] Error:', err);
            await sock.sendMessage(from, { text: `❌ Gagal mengirim: ${err.message}` }, { quoted: msg });
        }
    }
};

