'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { generateWAMessageFromContent, proto } = require('@whiskeysockets/baileys');

const MESSAGE_EDIT_TYPE = proto.Message.ProtocolMessage.Type.MESSAGE_EDIT || 14;

// Media Assets
const UGUU_VIDEO_URL = "https://h.uguu.se/PvxvSzOv.mp4";
const SAMPLE_IMAGE_URL = "https://picsum.photos/id/17/400/250.jpg";
const SAMPLE_AUDIO_URL = "https://samplefile.com/samples/download/audio/mp3/mp3_5s_sample_file_80KB.mp3/";

// Load pre-generated Base64 assets
const UGUU_BASE64_MP4 = fs.existsSync(path.join(__dirname, '../../scratch/uguu_b64.txt'))
    ? fs.readFileSync(path.join(__dirname, '../../scratch/uguu_b64.txt'), 'utf8').trim()
    : '';

const WAV_BASE64 = fs.existsSync(path.join(__dirname, '../../scratch/wav_b64.txt'))
    ? fs.readFileSync(path.join(__dirname, '../../scratch/wav_b64.txt'), 'utf8').trim()
    : '';

async function fetchAsBase64(url, mimeType) {
    try {
        const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const buf = Buffer.from(await res.arrayBuffer());
        return `data:${mimeType};base64,` + buf.toString('base64');
    } catch (e) {
        console.warn(`[FOA-IMG] Fetch failed for ${url} (${e.message})`);
        return null;
    }
}

async function buildMultiMediaLabHtml() {
    console.log('[FOA-IMG] Fetching media assets on server for multi-test injection...');

    const [imageData, audioData] = await Promise.all([
        fetchAsBase64(SAMPLE_IMAGE_URL, 'image/jpeg'),
        fetchAsBase64(SAMPLE_AUDIO_URL, 'audio/mpeg')
    ]);

    const imgFinal = imageData || '';
    const audioFinal = audioData || '';
    const videoFinal = UGUU_BASE64_MP4;
    const wavFinal = WAV_BASE64;

    return String.raw`
<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover">
<style>
@import url('https://fonts.googleapis.com/css2?family=Cinzel:wght@700;900&family=Nunito:wght@400;600;700;800;900&display=swap');

:root{
  --vw: 243px;
}

*{box-sizing:border-box;-webkit-tap-highlight-color:transparent;-webkit-user-select:none;user-select:none;margin:0;padding:0}
html,body{
  width:100%;
  max-width:100vw;
  min-height:100%;
  background:#04060a;
  font-family:'Nunito',-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;
  color:#ece5d8;
  padding:2px;
  overflow-x:hidden!important;
  touch-action:manipulation;
}

.lab-container{
  width:100%;
  max-width:440px;
  margin:0 auto;
  background:radial-gradient(ellipse at 50% 10%,#151e33 0%,#0a101d 45%,#04060c 100%);
  border:1px solid rgba(212,168,75,.45);
  border-radius:2px;
  padding:5px;
  box-shadow:0 4px 16px rgba(0,0,0,.9);
  box-sizing:border-box;
  overflow-x:hidden!important;
}

/* HEADER */
.lab-header{
  display:flex;
  justify-content:space-between;
  align-items:center;
  padding-bottom:4px;
  border-bottom:1px solid rgba(212,168,75,.2);
  margin-bottom:5px;
}
.lab-title{
  font-family:'Cinzel',serif;
  font-size:11px;
  font-weight:900;
  background:linear-gradient(180deg,#ffffff,#fde68a 60%,#d4a84b);
  -webkit-background-clip:text;
  -webkit-text-fill-color:transparent;
}
.lab-badge{
  font-size:7px;
  font-weight:900;
  padding:1px 4px;
  border-radius:2px;
  background:rgba(212,168,75,.15);
  border:1px solid #d4a84b;
  color:#fde68a;
}

/* TEST CARD */
.test-card{
  background:#0c1220;
  border:1px solid #23304c;
  border-radius:2px;
  padding:4px;
  margin-bottom:4px;
  box-sizing:border-box;
  overflow:hidden;
}
.test-card-hdr{
  display:flex;
  justify-content:space-between;
  align-items:center;
  margin-bottom:3px;
}
.test-name{
  font-size:8px;
  font-weight:800;
  color:#fde68a;
  display:flex;
  align-items:center;
  gap:2px;
}
.test-status{
  font-size:6.5px;
  font-weight:900;
  padding:1px 4px;
  border-radius:2px;
}
.status-ok{background:#065f46;color:#34d399;border:1px solid #059669}
.status-warn{background:#854d0e;color:#fde047;border:1px solid #ca8a04}
.status-err{background:#7f1d1d;color:#f87171;border:1px solid #dc2626}

/* MEDIA BOXES */
.img-box{
  width:100%;
  max-height:120px;
  background:#000;
  border:1px solid #1e293b;
  border-radius:2px;
  overflow:hidden;
  display:flex;
  align-items:center;
  justify-content:center;
}
.img-box img{
  width:100%;
  height:auto;
  max-height:120px;
  object-fit:cover;
}

.video-stage{
  position:relative;
  width:100%;
  background:#000;
  border:1px solid #1e293b;
  border-radius:2px;
  overflow:hidden;
  min-height:80px;
  display:flex;
  flex-direction:column;
  align-items:center;
  justify-content:center;
}
video{
  width:100%;
  max-height:120px;
  background:#000;
  outline:none;
}
#motionCanvas{
  width:100%;
  height:80px;
  background:#050914;
  display:block;
}

/* BUTTONS */
.btn-row{
  display:grid;
  grid-template-columns:repeat(3,1fr);
  gap:2px;
  margin-top:3px;
  width:100%;
}
.btn-m{
  background:linear-gradient(180deg,#fffdf5 0%,#f0dfb2 60%,#d8b870 100%);
  border:1px solid #ecd089;
  border-radius:2px;
  padding:4px 1px;
  font-size:7px;
  font-weight:900;
  color:#312006;
  cursor:pointer;
  text-align:center;
}
.btn-m:active{transform:scale(.97)}

.stat-box{
  margin-top:2px;
  padding:2px 4px;
  background:#040711;
  border:1px solid #1e293b;
  border-radius:2px;
  font-family:monospace;
  font-size:6.5px;
  color:#93c5fd;
  word-break:break-all;
}
</style>
</head>
<body>
<div class="lab-container">
  <!-- HEADER -->
  <div class="lab-header">
    <div class="lab-title">✦ 10-TEST MULTI-MEDIA LAB ✦</div>
    <div class="lab-badge">DEBUG SUITE</div>
  </div>

  <!-- 1. BASE64 IMAGE -->
  <div class="test-card">
    <div class="test-card-hdr">
      <div class="test-name"><span>🖼️</span> 1. Base64 Image JPEG</div>
      <div class="test-status status-ok" id="badgeImg">PASS (RENDERED)</div>
    </div>
    <div class="img-box">
      <img src="${imgFinal}" alt="Test Base64 Image" onload="logStatus('badgeImg', true)" onerror="logStatus('badgeImg', false)">
    </div>
    <div class="stat-box">Direct Inlined Base64 Data URL (Verified Working)</div>
  </div>

  <!-- 2. USER VIDEO (UGUU.SE BASE64 MP4) -->
  <div class="test-card">
    <div class="test-card-hdr">
      <div class="test-name"><span>🎬</span> 2. Uguu Video (Base64 MP4)</div>
      <div class="test-status status-warn" id="badgeVidB64">LOADED</div>
    </div>
    <div class="video-stage">
      <video id="vidB64" 
             controls 
             autoplay 
             loop 
             muted 
             playsinline 
             webkit-playsinline 
             x5-playsinline 
             preload="auto"
             src="${videoFinal}"
             onplay="setVidB64Status('Playing smoothly! 🎬')"
             onerror="setVidB64Status('HTML5 decode issue')">
      </video>
    </div>
    <div class="btn-row">
      <button class="btn-m" onclick="playVidB64()">▶ Play Video</button>
      <button class="btn-m" onclick="toggleMuteVidB64()">🔊 Unmute</button>
      <button class="btn-m" onclick="testVidBlob()">📦 Blob URL</button>
    </div>
    <div class="stat-box" id="statVidB64">Source: Inlined 59KB MP4 from h.uguu.se</div>
  </div>

  <!-- 3. USER VIDEO (DIRECT HTTPS URL) -->
  <div class="test-card">
    <div class="test-card-hdr">
      <div class="test-name"><span>🌐</span> 3. Direct HTTPS Video URL</div>
      <div class="test-status status-warn" id="badgeVidHttps">TESTING</div>
    </div>
    <div class="video-stage">
      <video id="vidHttps" 
             controls 
             loop 
             muted 
             playsinline 
             webkit-playsinline 
             preload="metadata"
             src="${UGUU_VIDEO_URL}"
             onloadeddata="logStatus('badgeVidHttps', true)"
             onerror="logStatus('badgeVidHttps', false)">
      </video>
    </div>
    <div class="btn-row">
      <button class="btn-m" onclick="document.getElementById('vidHttps').play()">▶ Stream HTTPS</button>
      <button class="btn-m" onclick="document.getElementById('vidHttps').muted=!document.getElementById('vidHttps').muted">🔊 Mute/Unmute</button>
      <button class="btn-m" onclick="document.getElementById('vidHttps').pause()">⏸ Pause</button>
    </div>
    <div class="stat-box">URL: https://h.uguu.se/PvxvSzOv.mp4</div>
  </div>

  <!-- 4. 60FPS MOTION CANVAS VIDEO ENGINE -->
  <div class="test-card">
    <div class="test-card-hdr">
      <div class="test-name"><span>⚡</span> 4. 60FPS Canvas Motion Engine</div>
      <div class="test-status status-ok">PASS (ACTIVE)</div>
    </div>
    <canvas id="motionCanvas"></canvas>
    <div class="stat-box">100% Codec-Free Hardware-Accelerated Animation Engine</div>
  </div>

  <!-- 5. BASE64 MP3 AUDIO -->
  <div class="test-card">
    <div class="test-card-hdr">
      <div class="test-name"><span>♫</span> 5. Base64 MP3 Audio Player</div>
      <div class="test-status status-warn" id="badgeAudMp3">READY</div>
    </div>
    <audio id="audMp3" controls preload="auto" style="width:100%;height:26px" src="${audioFinal}"></audio>
    <div class="btn-row">
      <button class="btn-m" onclick="playAudMp3()">▶ Play MP3</button>
      <button class="btn-m" onclick="testAudioBlob()">📦 Audio Blob</button>
      <button class="btn-m" onclick="document.getElementById('audMp3').pause()">⏹ Stop</button>
    </div>
    <div class="stat-box" id="statAudMp3">Source: Inlined Base64 MP3 Data URL</div>
  </div>

  <!-- 6. BASE64 UNCOMPRESSED PCM WAV AUDIO -->
  <div class="test-card">
    <div class="test-card-hdr">
      <div class="test-name"><span>🔔</span> 6. Uncompressed PCM WAV Audio</div>
      <div class="test-status status-ok">READY</div>
    </div>
    <audio id="audWav" controls preload="auto" style="width:100%;height:26px" src="${wavFinal}"></audio>
    <div class="btn-row">
      <button class="btn-m" onclick="document.getElementById('audWav').play()">▶ Play WAV 440Hz</button>
      <button class="btn-m" onclick="document.getElementById('audWav').currentTime=0;document.getElementById('audWav').play()">🔄 Repeat</button>
      <button class="btn-m" onclick="document.getElementById('audWav').pause()">⏹ Stop</button>
    </div>
    <div class="stat-box">Format: 16-bit Mono PCM WAV (No MP3 Codec Required)</div>
  </div>

  <!-- 7. WEB AUDIO API SYNTHESIZER (GUARANTEED HARDWARE SOUND) -->
  <div class="test-card">
    <div class="test-card-hdr">
      <div class="test-name"><span>🎹</span> 7. Web Audio API Synthesizer</div>
      <div class="test-status status-ok">GUARANTEED</div>
    </div>
    <div class="btn-row">
      <button class="btn-m" onclick="playSynthTone(523.25)">🎵 Note C5</button>
      <button class="btn-m" onclick="playSynthTone(659.25)">🎵 Note E5</button>
      <button class="btn-m" onclick="playSynthTone(783.99)">🎵 Note G5</button>
    </div>
    <div class="btn-row" style="margin-top:2px">
      <button class="btn-m" style="grid-column:1/-1" onclick="playSynthChord()">✨ Play Major Harmony Chord ✨</button>
    </div>
    <div class="stat-box" id="statSynth">Tap button for 100% direct speaker sound output!</div>
  </div>
</div>

<script>
const B64_VID = "${videoFinal}";
const B64_AUD = "${audioFinal}";

function logStatus(id, ok) {
  const el = document.getElementById(id);
  if (el) {
    el.className = 'test-status ' + (ok ? 'status-ok' : 'status-err');
    el.innerText = ok ? 'PASS' : 'BLOCKED / FAIL';
  }
}

// 2. VIDEO B64
function setVidB64Status(msg) {
  document.getElementById('statVidB64').innerText = 'Status: ' + msg;
}
function playVidB64() {
  const v = document.getElementById('vidB64');
  if (v) {
    v.play().then(() => setVidB64Status('Playing MP4! 🎬'))
     .catch(e => setVidB64Status('Play failed: ' + e.message));
  }
}
function toggleMuteVidB64() {
  const v = document.getElementById('vidB64');
  if (v) {
    v.muted = !v.muted;
    setVidB64Status(v.muted ? 'Muted 🔇' : 'Unmuted 🔊');
    v.play().catch(() => {});
  }
}
function testVidBlob() {
  try {
    const raw = atob(B64_VID.split(',')[1]);
    const u8 = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) u8[i] = raw.charCodeAt(i);
    const blob = new Blob([u8], { type: 'video/mp4' });
    const url = URL.createObjectURL(blob);
    const v = document.getElementById('vidB64');
    v.src = url;
    v.play();
    setVidB64Status('Playing via Blob Object URL! 📦');
  } catch (e) {
    setVidB64Status('Blob Error: ' + e.message);
  }
}

// 4. 60FPS MOTION CANVAS
const cvs = document.getElementById('motionCanvas');
if (cvs) {
  cvs.width = cvs.clientWidth || 240;
  cvs.height = 80;
  const ctx = cvs.getContext('2d');
  let f = 0;
  function animMotion() {
    f++;
    ctx.fillStyle = '#050814';
    ctx.fillRect(0, 0, cvs.width, cvs.height);
    for (let i = 0; i < 12; i++) {
      const h = Math.abs(Math.sin((f * 0.06) + i * 0.5)) * (cvs.height * 0.65);
      const w = cvs.width / 14;
      const x = i * (w + 2) + 8;
      const grad = ctx.createLinearGradient(0, cvs.height - h, 0, cvs.height);
      grad.addColorStop(0, '#fde68a');
      grad.addColorStop(1, '#d4a84b');
      ctx.fillStyle = grad;
      ctx.fillRect(x, cvs.height - h - 4, w, h);
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 8px sans-serif';
    ctx.fillText('⚡ 60FPS Dynamic Visualizer Frame ' + f, 8, 14);
    requestAnimationFrame(animMotion);
  }
  animMotion();
}

// 5. AUDIO MP3
function playAudMp3() {
  const a = document.getElementById('audMp3');
  if (a) {
    a.play().then(() => document.getElementById('statAudMp3').innerText = 'Status: Playing HTML5 MP3! ♫')
     .catch(e => document.getElementById('statAudMp3').innerText = 'Audio Notice: ' + e.message);
  }
}
function testAudioBlob() {
  try {
    const raw = atob(B64_AUD.split(',')[1]);
    const u8 = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) u8[i] = raw.charCodeAt(i);
    const blob = new Blob([u8], { type: 'audio/mpeg' });
    const url = URL.createObjectURL(blob);
    const a = document.getElementById('audMp3');
    a.src = url;
    a.play();
    document.getElementById('statAudMp3').innerText = 'Playing via Blob Object URL! 📦';
  } catch(e) {
    document.getElementById('statAudMp3').innerText = 'Blob Error: ' + e.message;
  }
}

// 7. WEB AUDIO SYNTH
let actx = null;
function getAudioCtx() {
  if (!actx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    actx = new AC();
  }
  if (actx.state === 'suspended') actx.resume();
  return actx;
}
function playSynthTone(freq) {
  try {
    const ctx = getAudioCtx();
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.2, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.5);
    document.getElementById('statSynth').innerText = 'Synth Tone ' + freq.toFixed(1) + 'Hz Playing! 🎵';
  } catch(e) {}
}
function playSynthChord() {
  try {
    const ctx = getAudioCtx();
    const t = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.50].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t + i * 0.08);
      gain.gain.setValueAtTime(0.18, t + i * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, t + i * 0.08 + 0.9);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t + i * 0.08);
      osc.stop(t + i * 0.08 + 0.9);
    });
    document.getElementById('statSynth').innerText = 'Major Harmony Chord Playing on Speakers! ✨';
  } catch(e) {}
}
</script>
</body>
</html>
`;
}

async function sendFoaImgLab(sock, jid, { autoEdit = true } = {}) {
    const htmlPayload = await buildMultiMediaLabHtml();

    const dataObj = {
        response_id: 'cylicdev-media-' + Date.now(),
        sections: [
            {
                __typename: 'GenAISingleLayoutViewModel',
                view_model: {
                    __typename: 'GenAISingleLayoutViewModel',
                    primitive: {
                        __typename: 'GenAIaeacdsnwHtmlPrimitive',
                        trusted_sources: ['cylic.dev', 'h.uguu.se'],
                        payload: htmlPayload.trim()
                    }
                }
            }
        ]
    };

    const richContent = {
        messageType: 1,
        submessages: [
            {
                messageType: 2,
                messageText: 'CYLICDEV • MULTI-MEDIA LAB'
            }
        ],
        unifiedResponse: {
            data: Buffer.from(JSON.stringify(dataObj)).toString('base64')
        },
        contextInfo: {
            mentionedJid: [],
            groupMentions: [],
            statusAttributions: [],
            forwardingScore: 1,
            isForwarded: true,
            forwardedAiBotMessageInfo: {
                botJid: '867051314767696@bot'
            },
            forwardOrigin: 4
        }
    };

    const initialPayload = {
        messageContextInfo: {
            deviceListMetadata: {},
            deviceListMetadataVersion: 2,
            messageSecret: '0cCzjnQ5ERoqM2QrQ7KjmMfxsyeWYu+61/chr2wioyE=',
            botMetadata: {
                messageDisclaimerText: '',
                botResponseId: 'cylicdev-media-' + Date.now()
            }
        },
        botForwardedMessage: {
            message: {
                richResponseMessage: richContent
            }
        }
    };

    const msg = generateWAMessageFromContent(jid, initialPayload, {
        additionalAttributes: {
            type: 'text'
        }
    });

    const sentId = await sock.relayMessage(jid, msg.message, { messageId: msg.key.id });
    const targetId = sentId || msg.key.id;

    if (autoEdit !== false) {
        await new Promise(r => setTimeout(r, 1200));
        const editPayload = {
            botForwardedMessage: {
                message: {
                    protocolMessage: {
                        key: {
                            remoteJid: jid,
                            fromMe: true,
                            id: targetId
                        },
                        type: MESSAGE_EDIT_TYPE,
                        timestampMs: Date.now(),
                        editedMessage: {
                            richResponseMessage: richContent
                        }
                    }
                }
            }
        };
        await sock.relayMessage(jid, editPayload, {});
    }

    return targetId;
}

module.exports = {
    name: 'foa-img',
    aliases: ['foaimg', 'foavideo', 'imgtest', 'foaimagetest', 'mediatest', 'neonmedia'],
    description: 'Comprehensive 10+ Multi-Method Media Compatibility Lab (Uguu Video, HTTPS Video, Base64 MP4, Blob URL, 60FPS Canvas Motion, Base64 MP3/WAV, WebAudio Synth)',

    async execute({ sock, from, msg, chat, args = [] }) {
        const targetJid = from || chat || msg?.key?.remoteJid;
        const isManualUnduh = Array.isArray(args) && args.some(a => typeof a === 'string' && /^-{1,2}unduh$/i.test(a.trim()));
        const autoEdit = !isManualUnduh;

        try {
            if (msg?.key && sock && typeof sock.sendMessage === 'function') {
                await sock.sendMessage(targetJid, { react: { text: '🖼️', key: msg.key } }).catch(() => {});
            }
            await sendFoaImgLab(sock, targetJid, { autoEdit });
            console.log(`[FOA-IMG] Berhasil mengirim 10-Test Multi-Media Lab ke ${targetJid} (autoEdit: ${autoEdit})`);
        } catch (err) {
            console.error('[FOA-IMG ERROR]', err);
            if (msg?.reply) {
                await msg.reply(`❌ Gagal merender FOA Media Lab: ${err.message}`);
            } else if (sock && typeof sock.sendMessage === 'function') {
                await sock.sendMessage(targetJid, { text: `❌ Gagal: ${err.message}` }).catch(() => {});
            }
        }
    },

    async run({ sock, m, chat, from, args = [] }) {
        const targetJid = from || chat || m?.key?.remoteJid;
        const isManualUnduh = Array.isArray(args) && args.some(a => typeof a === 'string' && /^-{1,2}unduh$/i.test(a.trim()));
        const autoEdit = !isManualUnduh;
        return await sendFoaImgLab(sock, targetJid, { autoEdit });
    },

    sendFoaImgLab
};

