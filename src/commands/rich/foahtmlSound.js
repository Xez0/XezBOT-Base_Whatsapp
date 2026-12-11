'use strict';

const crypto = require('crypto');
const { generateWAMessageFromContent, proto } = require('@whiskeysockets/baileys');

const MESSAGE_EDIT_TYPE = proto.Message.ProtocolMessage.Type.MESSAGE_EDIT || 14;

const SOUND_STUDIO_HTML = `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
<style>
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent;-webkit-user-select:none;user-select:none;margin:0;padding:0}
html,body{width:100%;overflow-x:hidden;background:#07090e;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:#e2e8f0;padding:6px}
.studio{position:relative;max-width:540px;margin:0 auto;background:linear-gradient(145deg,#0c1017,#141a24 50%,#090d14);border:2px solid #1e293b;border-radius:24px;padding:16px;box-shadow:0 12px 35px rgba(0,0,0,.7),inset 0 1px 0 rgba(255,255,255,.1);touch-action:none}
.hdr{display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;padding-bottom:8px;border-bottom:1px solid #1e293b}
.logo{font-size:16px;font-weight:900;letter-spacing:1px;background:linear-gradient(90deg,#00f2fe,#4facfe,#9d4edd);-webkit-background-clip:text;-webkit-text-fill-color:transparent}
.badge{font-size:10px;font-weight:800;letter-spacing:1px;padding:3px 8px;border-radius:12px;background:rgba(0,242,254,.12);border:1px solid rgba(0,242,254,.3);color:#00f2fe}
.oled{position:relative;background:#05070a;border:2px solid #1e293b;border-radius:14px;padding:10px;margin-bottom:12px;box-shadow:inset 0 0 16px rgba(0,0,0,.9);overflow:hidden}
#scopeCanvas{display:block;width:100%;height:68px;border-radius:8px;background:#020406}
.oled-info{display:flex;justify-content:space-between;align-items:center;margin-top:8px;font-family:monospace;font-size:11px;color:#94a3b8}
.oled-freq{font-weight:bold;color:#00f2fe;font-size:13px;text-shadow:0 0 8px rgba(0,242,254,.6)}
.oled-status{color:#10b981;font-size:11px}
.sec-title{font-size:11px;font-weight:800;letter-spacing:1.5px;text-transform:uppercase;color:#64748b;margin:12px 0 6px 2px}
.wave-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-bottom:12px}
.wave-btn{background:#141b26;border:1px solid #233044;border-radius:10px;padding:8px 4px;color:#94a3b8;font-size:11px;font-weight:700;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:3px;transition:all .15s}
.wave-btn.active{background:linear-gradient(135deg,#00f2fe,#4facfe);border-color:#00f2fe;color:#07090e;box-shadow:0 0 14px rgba(0,242,254,.4)}
.wave-btn span{font-size:16px}
.slider-group{background:#0d131d;border:1px solid #1e293b;border-radius:12px;padding:10px 12px;margin-bottom:10px}
.slider-hdr{display:flex;justify-content:space-between;font-size:11px;font-weight:700;color:#94a3b8;margin-bottom:6px}
input[type=range]{-webkit-appearance:none;width:100%;height:6px;border-radius:4px;background:#1e293b;outline:none}
input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:18px;height:18px;border-radius:50%;background:#00f2fe;box-shadow:0 0 8px #00f2fe;cursor:pointer}
.pitch-presets{display:flex;gap:4px;margin-top:8px}
.preset-chip{flex:1;background:#141b26;border:1px solid #233044;border-radius:6px;padding:5px 0;font-size:9px;font-weight:800;color:#94a3b8;text-align:center;cursor:pointer}
.preset-chip:active{background:#00f2fe;color:#07090e}
.fx-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:12px}
.fx-btn{background:linear-gradient(135deg,#161e2b,#1a2434);border:1px solid #283950;border-radius:10px;padding:10px 6px;color:#f1f5f9;font-size:11px;font-weight:700;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:5px;box-shadow:0 3px 6px rgba(0,0,0,.3)}
.fx-btn:active{transform:scale(.95);background:#4facfe;color:#07090e;box-shadow:0 0 10px #4facfe}
.drum-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-bottom:12px}
.drum-pad{background:linear-gradient(135deg,#20182b,#2b1a38);border:1px solid #4a2866;border-radius:10px;padding:12px 4px;color:#f3e8ff;font-size:11px;font-weight:800;text-align:center;cursor:pointer;box-shadow:0 3px 6px rgba(0,0,0,.4)}
.drum-pad:active{transform:scale(.93);background:linear-gradient(135deg,#d946ef,#a855f7);color:#fff;box-shadow:0 0 14px #d946ef}
.piano{position:relative;display:flex;height:84px;background:#0d131d;border:2px solid #1e293b;border-radius:12px;padding:4px;overflow:hidden;margin-bottom:12px}
.w-key{flex:1;background:linear-gradient(180deg,#fff,#e2e8f0 85%,#cbd5e1);border:1px solid #94a3b8;border-radius:0 0 6px 6px;margin:0 1px;cursor:pointer;display:flex;align-items:flex-end;justify-content:center;padding-bottom:5px;color:#334155;font-size:10px;font-weight:800;box-shadow:0 3px 3px rgba(0,0,0,.3)}
.w-key:active,.w-key.playing{background:#00f2fe;color:#07090e;box-shadow:0 0 10px #00f2fe;transform:translateY(2px)}
.b-key{position:absolute;z-index:2;width:7.5%;height:52px;background:linear-gradient(180deg,#1e293b,#020617);border:1px solid #000;border-radius:0 0 4px 4px;cursor:pointer;box-shadow:0 2px 5px rgba(0,0,0,.7)}
.b-key:active,.b-key.playing{background:#9d4edd;box-shadow:0 0 10px #9d4edd;transform:translateY(2px)}
.juke-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:6px;margin-bottom:8px}
.juke-btn{background:#111823;border:1px solid #1f2d40;border-radius:10px;padding:10px 8px;color:#cbd5e1;font-size:11px;font-weight:700;cursor:pointer;display:flex;align-items:center;gap:6px}
.juke-btn:active{background:#10b981;color:#07090e;box-shadow:0 0 10px #10b981}
.stop-btn{width:100%;background:#ef4444;border:none;border-radius:10px;padding:9px;color:#fff;font-size:11px;font-weight:800;cursor:pointer;margin-top:4px}
.stop-btn:active{transform:scale(.97)}
</style>
</head>
<body>
<div class="studio">
  <div class="hdr">
    <div class="logo">⚡ XEZ AUDIO SYNTH PRO</div>
    <div class="badge">FOA SOUND V2</div>
  </div>

  <div class="oled">
    <canvas id="scopeCanvas" width="460" height="68"></canvas>
    <div class="oled-info">
      <div>FREQ: <span id="dispFreq" class="oled-freq">440 Hz (A4)</span></div>
      <div>STATUS: <span id="dispStatus" class="oled-status">READY</span></div>
    </div>
  </div>

  <div class="sec-title">WAVEFORM TYPE</div>
  <div class="wave-grid">
    <button class="wave-btn active" onclick="setWave('sine', this)"><span>〰️</span>Sine</button>
    <button class="wave-btn" onclick="setWave('square', this)"><span>🔲</span>Square</button>
    <button class="wave-btn" onclick="setWave('sawtooth', this)"><span>⚡</span>Saw</button>
    <button class="wave-btn" onclick="setWave('triangle', this)"><span>📐</span>Triangle</button>
  </div>

  <div class="slider-group">
    <div class="slider-hdr">
      <span>FREQUENCY PITCH</span>
      <span id="sliderVal" style="color:#00f2fe">440 Hz</span>
    </div>
    <input id="freqSlider" type="range" min="40" max="2500" value="440" oninput="onFreqChange(this.value)">
    <div class="pitch-presets">
      <div class="preset-chip" onclick="quickTone(55, 'Sub Bass')">55Hz</div>
      <div class="preset-chip" onclick="quickTone(110, 'Bass')">110Hz</div>
      <div class="preset-chip" onclick="quickTone(220, 'Low')">220Hz</div>
      <div class="preset-chip" onclick="quickTone(440, 'A4')">440Hz</div>
      <div class="preset-chip" onclick="quickTone(880, 'A5')">880Hz</div>
      <div class="preset-chip" onclick="quickTone(1760, 'High')">1.7kHz</div>
    </div>
  </div>

  <div class="sec-title">PIANO OCTAVE (C4 - C5)</div>
  <div class="piano">
    <div class="w-key" onclick="playNote(261.63, 'C4')">C4</div>
    <div class="w-key" onclick="playNote(293.66, 'D4')">D4</div>
    <div class="w-key" onclick="playNote(329.63, 'E4')">E4</div>
    <div class="w-key" onclick="playNote(349.23, 'F4')">F4</div>
    <div class="w-key" onclick="playNote(392.00, 'G4')">G4</div>
    <div class="w-key" onclick="playNote(440.00, 'A4')">A4</div>
    <div class="w-key" onclick="playNote(493.88, 'B4')">B4</div>
    <div class="w-key" onclick="playNote(523.25, 'C5')">C5</div>
    <div class="b-key" style="left:8.5%" onclick="playNote(277.18, 'C#4')"></div>
    <div class="b-key" style="left:21%" onclick="playNote(311.13, 'D#4')"></div>
    <div class="b-key" style="left:46%" onclick="playNote(369.99, 'F#4')"></div>
    <div class="b-key" style="left:58.5%" onclick="playNote(415.30, 'G#4')"></div>
    <div class="b-key" style="left:71%" onclick="playNote(466.16, 'A#4')"></div>
  </div>

  <div class="sec-title">ARCADE & CYBER SFX</div>
  <div class="fx-grid">
    <button class="fx-btn" onclick="sfxCoin()">🪙 Coin Chime</button>
    <button class="fx-btn" onclick="sfxLaser()">🔫 Laser Beam</button>
    <button class="fx-btn" onclick="sfxPowerup()">🍄 Power-Up</button>
    <button class="fx-btn" onclick="sfxWarp()">🛸 Cyber Warp</button>
    <button class="fx-btn" onclick="sfxGlitch()">⚡ Glitch Burst</button>
    <button class="fx-btn" onclick="sfxFanfare()">🏆 Victory</button>
  </div>

  <div class="sec-title">808 DRUM SYNTHESIS</div>
  <div class="drum-grid">
    <button class="drum-pad" onclick="drumKick()">🥁 KICK</button>
    <button class="drum-pad" onclick="drumSnare()">💥 SNARE</button>
    <button class="drum-pad" onclick="drumHat()">🔔 HI-HAT</button>
    <button class="drum-pad" onclick="drumClap()">👏 CLAP</button>
  </div>

  <div class="sec-title">MELODY JUKEBOX</div>
  <div class="juke-grid">
    <button class="juke-btn" onclick="playSong('mario')">🍄 Super Mario</button>
    <button class="juke-btn" onclick="playSong('undertale')">💀 Megalovania</button>
    <button class="juke-btn" onclick="playSong('coffin')">⚰️ Astronomia</button>
    <button class="juke-btn" onclick="playSong('nokia')">📱 Nokia Ring</button>
  </div>
  <button class="stop-btn" onclick="stopAll()">🛑 STOP MELODY</button>
</div>

<script>
let audioCtx = null, curWave = 'sine', activeOsc = null, isPlayingMelody = false, abortMelody = false;
const scope = document.getElementById('scopeCanvas'), sCtx = scope.getContext('2d');
let analyser = null, dataArray = null;

function getAudio() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 256;
    dataArray = new Uint8Array(analyser.frequencyBinCount);
    drawVisualizer();
  }
  if (audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

function setWave(type, btn) {
  curWave = type;
  document.querySelectorAll('.wave-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  setStatus('Waveform: ' + type.toUpperCase());
}

function setStatus(txt) {
  document.getElementById('dispStatus').textContent = txt;
}

function setFreqInfo(hz, note = '') {
  document.getElementById('dispFreq').textContent = Math.round(hz) + ' Hz ' + (note ? '(' + note + ')' : '');
  document.getElementById('sliderVal').textContent = Math.round(hz) + ' Hz';
  document.getElementById('freqSlider').value = hz;
}

function playTone(freq, dur = 0.35, type = curWave, gainVal = 0.3) {
  const ctx = getAudio();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime);
  gain.gain.setValueAtTime(0.0001, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(gainVal, ctx.currentTime + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
  osc.connect(gain);
  gain.connect(analyser);
  analyser.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + dur + 0.05);
}

function onFreqChange(val) {
  setFreqInfo(val);
  playTone(Number(val), 0.25, curWave, 0.25);
  setStatus('LIVE PITCH');
}

function quickTone(hz, label) {
  setFreqInfo(hz, label);
  playTone(hz, 0.4, curWave, 0.35);
  setStatus('PLAYING ' + label);
}

function playNote(freq, note) {
  setFreqInfo(freq, note);
  playTone(freq, 0.4, curWave, 0.35);
  setStatus('NOTE ' + note);
}

/* SFX ENGINES */
function sfxCoin() {
  setStatus('SFX COIN');
  playTone(987.77, 0.1, 'square', 0.25);
  setTimeout(() => playTone(1318.51, 0.35, 'square', 0.28), 100);
}

function sfxLaser() {
  setStatus('SFX LASER');
  const ctx = getAudio();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(880, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(110, ctx.currentTime + 0.22);
  gain.gain.setValueAtTime(0.3, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.22);
  osc.connect(gain);
  gain.connect(analyser);
  analyser.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.25);
}

function sfxPowerup() {
  setStatus('SFX POWER-UP');
  const notes = [330, 392, 659, 523, 587, 784];
  notes.forEach((f, i) => setTimeout(() => playTone(f, 0.12, 'triangle', 0.3), i * 65));
}

function sfxWarp() {
  setStatus('SFX WARP');
  const ctx = getAudio();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(150, ctx.currentTime);
  osc.frequency.linearRampToValueAtTime(1200, ctx.currentTime + 0.35);
  gain.gain.setValueAtTime(0.3, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.38);
  osc.connect(gain);
  gain.connect(analyser);
  analyser.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.4);
}

function sfxGlitch() {
  setStatus('SFX GLITCH');
  for (let i = 0; i < 7; i++) {
    setTimeout(() => playTone(200 + Math.random() * 1400, 0.04, 'square', 0.2), i * 35);
  }
}

function sfxFanfare() {
  setStatus('SFX VICTORY');
  const mel = [[523.25, 120], [523.25, 120], [523.25, 120], [659.25, 360], [587.33, 160], [659.25, 160], [783.99, 450]];
  let t = 0;
  mel.forEach(([f, d]) => {
    setTimeout(() => playTone(f, d/1000, 'triangle', 0.35), t);
    t += d + 30;
  });
}

/* 808 DRUM SYNTHESIS */
function drumKick() {
  setStatus('DRUM 808 KICK');
  const ctx = getAudio();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.frequency.setValueAtTime(140, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(35, ctx.currentTime + 0.28);
  gain.gain.setValueAtTime(0.6, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
  osc.connect(gain);
  gain.connect(analyser);
  analyser.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.32);
}

function drumSnare() {
  setStatus('DRUM SNARE');
  playTone(220, 0.12, 'triangle', 0.4);
  const ctx = getAudio();
  const bufferSize = ctx.sampleRate * 0.12;
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
  const noise = ctx.createBufferSource();
  noise.buffer = buffer;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.35, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
  noise.connect(gain);
  gain.connect(analyser);
  analyser.connect(ctx.destination);
  noise.start();
}

function drumHat() {
  setStatus('DRUM HI-HAT');
  const ctx = getAudio();
  const bufferSize = ctx.sampleRate * 0.05;
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
  const noise = ctx.createBufferSource();
  noise.buffer = buffer;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.25, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.05);
  noise.connect(gain);
  gain.connect(analyser);
  analyser.connect(ctx.destination);
  noise.start();
}

function drumClap() {
  setStatus('DRUM CLAP');
  [0, 15, 30].forEach(d => setTimeout(drumHat, d));
}

/* MELODY SEQUENCER */
const SONGS = {
  mario: [[659.25,120],[659.25,120],[0,100],[659.25,120],[0,100],[523.25,120],[659.25,140],[783.99,280],[0,150],[392.00,280]],
  undertale: [[293.66,130],[293.66,130],[587.33,180],[440.00,240],[0,80],[415.30,160],[392.00,160],[349.23,160],[293.66,130],[349.23,130],[392.00,130]],
  coffin: [[392,150],[392,150],[392,150],[392,150],[493.88,150],[440,150],[392,150],[329.63,220],[329.63,180],[392,150],[440,150],[493.88,250]],
  nokia: [[659.25,140],[587.33,140],[369.99,220],[415.30,220],[554.37,140],[493.88,140],[293.66,220],[329.63,220],[440.00,140],[392.00,140],[246.94,220],[277.18,220],[440.00,380]]
};

async function playSong(name) {
  if (isPlayingMelody) { abortMelody = true; await new Promise(r => setTimeout(r, 100)); }
  isPlayingMelody = true;
  abortMelody = false;
  setStatus('PLAYING ' + name.toUpperCase());
  const song = SONGS[name];
  for (let [f, d] of song) {
    if (abortMelody) break;
    if (f > 0) playTone(f, d / 1000, 'square', 0.28);
    await new Promise(r => setTimeout(r, d + 40));
  }
  isPlayingMelody = false;
  setStatus('READY');
}

function stopAll() {
  abortMelody = true;
  isPlayingMelody = false;
  setStatus('STOPPED');
}

/* REALTIME VISUALIZER OSCILLOSCOPE */
function drawVisualizer() {
  requestAnimationFrame(drawVisualizer);
  if (!analyser) return;
  analyser.getByteTimeDomainData(dataArray);
  sCtx.fillStyle = '#020406';
  sCtx.fillRect(0, 0, scope.width, scope.height);
  sCtx.lineWidth = 2;
  sCtx.strokeStyle = '#00f2fe';
  sCtx.shadowColor = '#00f2fe';
  sCtx.shadowBlur = 8;
  sCtx.beginPath();
  const sliceWidth = scope.width * 1.0 / dataArray.length;
  let x = 0;
  for (let i = 0; i < dataArray.length; i++) {
    const v = dataArray[i] / 128.0;
    const y = v * scope.height / 2;
    if (i === 0) sCtx.moveTo(x, y);
    else sCtx.lineTo(x, y);
    x += sliceWidth;
  }
  sCtx.lineTo(scope.width, scope.height / 2);
  sCtx.stroke();
  sCtx.shadowBlur = 0;
}
</script>
</body>
</html>`;

async function sendSoundStudio(sock, jid, options = {}) {
    const targetId = options.messageId || `3A${Date.now()}.${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const typename = options.typename || 'FOAHtmlPrimitiveDemoDONOTUSE';

    const richContent = {
        messageType: 1,
        submessages: [
            {
                messageType: 2,
                messageText: '🔊 XEZ AUDIO SYNTH PRO (Interactive Web Audio Studio)'
            }
        ],
        unifiedResponse: {
            data: Buffer.from(
                JSON.stringify({
                    response_id: crypto.randomUUID ? crypto.randomUUID() : `res_${Date.now()}`,
                    sections: [
                        {
                            view_model: {
                                primitive: {
                                    __typename: typename,
                                    payload: SOUND_STUDIO_HTML.trim(),
                                    trusted_sources: []
                                },
                                __typename: 'GenAISingleLayoutViewModel'
                            }
                        }
                    ]
                })
            ).toString('base64')
        },
        contextInfo: {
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
            botMetadata: {}
        },
        botForwardedMessage: {
            message: {
                richResponseMessage: richContent
            }
        }
    };

    const msg = generateWAMessageFromContent(jid, initialPayload, { messageId: targetId });
    await sock.relayMessage(jid, msg.message, { messageId: targetId });

    // Auto-edit in-place (celah T2) unless -unduh flag is given
    if (options.autoEdit !== false) {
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
    name: 'foahtml-sound',
    aliases: ['foahtmlsound', 'htmlsound', 'synth', 'audiosynth', 'soundtest', 'sound', 'sounds'],
    description: 'Buka Studio Audio Synthesizer Interaktif (FOAHtml Sound Engine) dengan Visualizer, Piano, SFX, 808 Drums, dan Jukebox Melodi',

    async execute({ sock, from, msg, chat, args = [] }) {
        const targetJid = from || chat || msg?.key?.remoteJid;
        const isManualUnduh = Array.isArray(args) && args.some(a => typeof a === 'string' && /^-{1,2}unduh$/i.test(a.trim()));
        const autoEdit = !isManualUnduh;

        try {
            if (msg?.key) {
                await sock.sendMessage(targetJid, { react: { text: '🔊', key: msg.key } }).catch(() => {});
            }
            await sendSoundStudio(sock, targetJid, { autoEdit });
            console.log(`[FOAHTML-SOUND] Berhasil mengirim Audio Synth Studio ke ${targetJid} (autoEdit: ${autoEdit})`);
        } catch (err) {
            console.error('[FOAHTML-SOUND ERROR]', err);
            if (msg?.reply) {
                await msg.reply(`❌ Gagal merender Sound Studio: ${err.message}`);
            } else if (sock?.sendMessage) {
                await sock.sendMessage(targetJid, { text: `❌ Gagal: ${err.message}` }).catch(() => {});
            }
        }
    },

    async run({ sock, m, chat, from, args = [] }) {
        const targetJid = from || chat || m?.key?.remoteJid;
        const isManualUnduh = Array.isArray(args) && args.some(a => typeof a === 'string' && /^-{1,2}unduh$/i.test(a.trim()));
        const autoEdit = !isManualUnduh;
        return await sendSoundStudio(sock, targetJid, { autoEdit });
    },

    sendSoundStudio,
    SOUND_STUDIO_HTML
};

