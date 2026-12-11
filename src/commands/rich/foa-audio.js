'use strict';

const fs = require('fs');
const path = require('path');
const { generateWAMessageFromContent } = require('@whiskeysockets/baileys');

// User WhatsApp Audio (19.5s Full)
const USER_WHATSAPP_AUDIO_B64 = fs.existsSync(path.join(__dirname, '../../scratch/user_whatsapp_audio_b64.txt'))
    ? fs.readFileSync(path.join(__dirname, '../../scratch/user_whatsapp_audio_b64.txt'), 'utf8').trim()
    : '';

function buildCleanAudioHtml() {
    return String.raw`
<style>
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
html,body{margin:0;padding:0;width:100%;background:transparent;color:#fff;font-family:Arial,Helvetica,sans-serif}
body{overflow:hidden}
.wrap{width:100%;max-width:620px;margin:0 auto;padding:7px}
.card{width:100%;overflow:hidden;padding:14px;border-radius:22px;background:linear-gradient(145deg,#131826 0%,#0d111a 55%,#080b12 100%);border:1px solid rgba(255,255,255,.1)}
.header{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px}
.brand{display:flex;align-items:center;min-width:0}
.icon{display:flex;align-items:center;justify-content:center;width:44px;height:44px;margin-right:10px;border-radius:14px;background:linear-gradient(145deg,#06b6d4,#0284c7);flex-shrink:0}
.iconText{font-size:20px;font-weight:900}.eyebrow{color:#7dd3fc;font-size:7px;font-weight:900;letter-spacing:1.7px}.title{margin-top:3px;font-size:17px;font-weight:900}
.ready{padding:7px 9px;border-radius:999px;background:rgba(56,189,248,.07);border:1px solid rgba(56,189,248,.25);color:#38bdf8;font-size:7px;font-weight:900}

.audioBox{position:relative;display:block;width:100%;height:180px;min-height:180px;overflow:hidden;border-radius:15px;background:#05070d;border:1px solid rgba(56,189,248,.18)}
.audioBox canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.playOverlay{position:absolute;z-index:20;top:50%;left:50%;transform:translate(-50%,-50%);display:flex;align-items:center;justify-content:center;width:66px;height:66px;border-radius:50%;background:rgba(12,18,30,.92);border:1px solid rgba(56,189,248,.35);color:#38bdf8;cursor:pointer}
.playOverlay.hidden{display:none}.playIcon{margin-left:4px;font-size:27px;font-weight:900}

.progressWrap{display:flex;align-items:center;gap:8px;margin-top:10px}
.progressBar{flex:1;height:6px;background:#1e293b;border-radius:3px;overflow:hidden;cursor:pointer;position:relative}
.progressFill{height:100%;width:0%;background:linear-gradient(90deg,#06b6d4,#38bdf8);border-radius:3px;transition:width .1s linear}
.timeText{color:#94a3b8;font-size:8px;font-family:monospace;font-weight:900;min-width:65px;text-align:right}

.info{display:grid;grid-template-columns:repeat(3,1fr);gap:7px;margin-top:10px}.infoItem{padding:9px 5px;text-align:center;border-radius:10px;background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.06)}
.infoValue{font-size:9px;font-weight:900;color:#38bdf8}.infoLabel{margin-top:3px;color:#64748b;font-size:6px;font-weight:900;letter-spacing:1px}

.actions{display:flex;gap:8px;margin-top:10px}.actionButton{flex:1;display:flex;align-items:center;justify-content:center;min-height:38px;padding:10px 4px;border-radius:10px;border:1px solid rgba(255,255,255,.12);background:linear-gradient(135deg,#0369a1,#075985);color:#fff;font-size:8px;font-weight:900;cursor:pointer;user-select:none;-webkit-user-select:none}
.actionButton:active{transform:scale(.96)}

.debugTitle{margin-top:11px;margin-bottom:5px;display:flex;justify-content:space-between;align-items:center;color:#38bdf8;font-size:7px;font-weight:900;letter-spacing:1.2px}
.btnCopy{background:linear-gradient(135deg,#0284c7,#0369a1);border:1px solid #38bdf8;border-radius:3px;color:#fff;font-size:6.5px;font-weight:900;padding:2px 7px;cursor:pointer}
.debug{display:block;width:100%;min-height:100px;max-height:180px;overflow:auto;padding:10px;border-radius:11px;background:#03131e;border:1px solid #075985;color:#67e8f9;font-family:monospace;font-size:7px;line-height:1.5;white-space:pre-wrap;overflow-wrap:anywhere}
.footer{padding-top:12px;text-align:center;color:#555163;font-size:6px;font-weight:900;letter-spacing:1.2px}
</style>
<div class="wrap"><div class="card">
  <div class="header">
    <div class="brand">
      <div class="icon"><span class="iconText">🔊</span></div>
      <div>
        <div class="eyebrow">CYLICDEV AUDIO CENTER</div>
        <div class="title">USER AUDIO PLAYER</div>
      </div>
    </div>
    <div class="ready">19.5s FULL</div>
  </div>

  <div id="audioBox" class="audioBox">
    <canvas id="vizCanvas"></canvas>
    <div id="overlayPlay" class="playOverlay" role="button"><span class="playIcon">▶</span></div>
  </div>

  <div class="progressWrap">
    <div class="progressBar" id="progressWrap" onclick="seekProgress(event)">
      <div class="progressFill" id="progressFill"></div>
    </div>
    <div class="timeText" id="timeText">00:00 / 00:19</div>
  </div>

  <div class="info">
    <div class="infoItem"><div class="infoValue">MP3</div><div class="infoLabel">FORMAT</div></div>
    <div class="infoItem"><div class="infoValue">114 KB</div><div class="infoLabel">SIZE</div></div>
    <div class="infoItem"><div class="infoValue">19.5s</div><div class="infoLabel">DURATION</div></div>
  </div>

  <div class="actions">
    <div id="createBtn" class="actionButton">CREATE</div>
    <div id="loadBtn" class="actionButton">LOAD</div>
    <div id="playBtn" class="actionButton">PLAY</div>
    <div id="muteBtn" class="actionButton">MUTE</div>
    <div id="pauseBtn" class="actionButton">PAUSE</div>
  </div>

  <div class="debugTitle">
    <span>LIVE DOM / AUDIO DEBUG</span>
    <button class="btnCopy" id="btnCopyDebug" onclick="copyLogs()">📋 Copy Log</button>
  </div>
  <div id="debug" class="debug">STARTING AUDIO ENGINE...</div>
  <div class="footer">AUDIOBOX → CREATEELEMENT → USER GESTURE → PLAY</div>
</div></div>

<script>
(function(){
  var debug = document.getElementById('debug');
  var box = document.getElementById('audioBox');
  var overlay = document.getElementById('overlayPlay');
  var createBtn = document.getElementById('createBtn');
  var loadBtn = document.getElementById('loadBtn');
  var playBtn = document.getElementById('playBtn');
  var muteBtn = document.getElementById('muteBtn');
  var pauseBtn = document.getElementById('pauseBtn');
  var progressFill = document.getElementById('progressFill');
  var timeText = document.getElementById('timeText');

  var cvs = document.getElementById('vizCanvas');
  var ctx = cvs ? cvs.getContext('2d') : null;

  var audio = null;
  var logs = [];
  var isMuted = false;
  var isPlaying = false;
  var AUDIO_SRC = "${USER_WHATSAPP_AUDIO_B64}";

  function write(text){
    var now = new Date();
    var stamp = String(now.getHours()).padStart(2,'0')+':'+String(now.getMinutes()).padStart(2,'0')+':'+String(now.getSeconds()).padStart(2,'0')+'.'+String(now.getMilliseconds()).padStart(3,'0');
    logs.push(stamp + ' ' + text);
    if(logs.length > 25) logs.shift();
    if(debug){ debug.textContent = logs.join('\n'); try{ debug.scrollTop = debug.scrollHeight; }catch(e){} }
  }

  function num(value){ return typeof value === 'number' && isFinite(value) ? value.toFixed(2) : String(value); }
  function errorName(code){ return code === 1 ? 'ABORTED' : code === 2 ? 'NETWORK' : code === 3 ? 'DECODE' : code === 4 ? 'SRC_NOT_SUPPORTED' : 'UNKNOWN'; }
  function state(prefix){
    if(!audio) return prefix + ' audio=NULL';
    var err = audio.error ? audio.error.code + '/' + errorName(audio.error.code) : 'null';
    return prefix + ' connected=' + audio.isConnected + ' ready=' + audio.readyState + ' net=' + audio.networkState + ' paused=' + audio.paused + ' ended=' + audio.ended + ' t=' + num(audio.currentTime) + '/' + num(audio.duration) + ' err=' + err;
  }

  function attachAudioEvents(){
    if(!audio) return;
    ['loadstart','durationchange','loadedmetadata','loadeddata','canplay','canplaythrough','play','playing','pause','waiting','stalled','suspend','seeking','seeked','ended','emptied','abort','error'].forEach(function(name){
      audio.addEventListener(name, function(){
        write('AUDIO ' + name.toUpperCase());
        write(state('STATE'));
        if(name === 'playing'){
          isPlaying = true;
          if(overlay) overlay.classList.add('hidden');
        }
        if(name === 'pause' || name === 'ended'){
          isPlaying = false;
          if(overlay && !audio.ended) overlay.classList.remove('hidden');
        }
      });
    });

    audio.addEventListener('timeupdate', function(){
      if(audio.duration){
        var pct = (audio.currentTime / audio.duration) * 100;
        progressFill.style.width = pct + '%';
        timeText.innerText = formatTime(audio.currentTime) + ' / ' + formatTime(audio.duration);
      }
    });
  }

  function createAudio(){
    write('CREATE REQUEST');
    try{
      if(!box){ write('FAIL audioBox=NULL'); return null; }
      var oldAudio = box.querySelector('audio');
      if(oldAudio){ try{ oldAudio.pause(); }catch(e){} oldAudio.remove(); write('OLD AUDIO REMOVED'); }
      audio = document.createElement('audio');
      write('createElement(audio)=' + (audio ? 'OBJECT' : 'NULL'));
      if(!audio){ write('CREATE FAILED'); return null; }
      audio.id = 'dynamicAudioPlayer';
      audio.controls = false;
      audio.autoplay = false;
      audio.preload = 'auto';
      audio.setAttribute('playsinline', '');
      audio.setAttribute('webkit-playsinline', '');

      attachAudioEvents();

      try{
        audio.src = AUDIO_SRC;
        write('SRC SET len=' + audio.src.length);
      }catch(e){ write('SRC ERROR ' + e.name + ': ' + e.message); }

      box.appendChild(audio);
      write('isConnected=' + audio.isConnected);
      try{ audio.load(); write('audio.load() CALLED'); }catch(e){ write('LOAD ERROR ' + e.name + ': ' + e.message); }
      write(state('AFTER CREATE'));
      return audio;
    }catch(e){
      write('CREATE FATAL ' + (e.name || 'Error') + ': ' + (e.message || String(e)));
      return null;
    }
  }

  async function doPlay(source){
    write(source + ' PLAY REQUEST');
    if(!audio){ write('audio=NULL -> create'); createAudio(); }
    if(!audio){ write('PLAY ABORT audio=NULL'); return; }
    write(state('BEFORE PLAY'));
    try{
      var promise = audio.play();
      write('play() result=' + (promise ? typeof promise.then : String(promise)));
      if(promise && typeof promise.then === 'function') await promise;
      write('PLAY PROMISE RESOLVED');
      write(state('AFTER PLAY'));
      if(overlay) overlay.classList.add('hidden');
    }catch(e){
      write('PLAY REJECTED ' + (e.name || 'Error') + ': ' + (e.message || String(e)));
      write(state('PLAY ERROR'));
    }
  }

  window.seekProgress = function(e){
    var wrap = document.getElementById('progressWrap');
    var rect = wrap.getBoundingClientRect();
    var pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    if(audio && audio.duration){
      audio.currentTime = pct * audio.duration;
    }
  };

  window.copyLogs = function(){
    var text = logs.join('\n');
    var btn = document.getElementById('btnCopyDebug');
    if(navigator.clipboard && navigator.clipboard.writeText){
      navigator.clipboard.writeText(text).then(function(){
        btn.innerText = '✅ Copied!';
        setTimeout(function(){ btn.innerText = '📋 Copy Log'; }, 2000);
      }).catch(function(){ fallbackCopy(text, btn); });
    } else {
      fallbackCopy(text, btn);
    }
  };

  function fallbackCopy(text, btn){
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.top = '0';
    ta.style.left = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    try{
      document.execCommand('copy');
      btn.innerText = '✅ Copied!';
      setTimeout(function(){ btn.innerText = '📋 Copy Log'; }, 2000);
    }catch(e){ btn.innerText = '❌ Failed'; }
    document.body.removeChild(ta);
  }

  function formatTime(s){
    if(!s || isNaN(s)) return '00:00';
    var m = Math.floor(s / 60);
    var sec = Math.floor(s % 60);
    return String(m).padStart(2,'0') + ':' + String(sec).padStart(2,'0');
  }

  // 60FPS Equalizer Visualization Loop
  function renderVisualizer(){
    if(cvs && ctx){
      var w = cvs.width = cvs.clientWidth || 300;
      var h = cvs.height = cvs.clientHeight || 180;
      ctx.clearRect(0, 0, w, h);

      var numBars = 32;
      var barWidth = (w / numBars) - 2;
      var t = Date.now() / 300;

      for(var i = 0; i < numBars; i++){
        var barHeight = 0;
        if(isPlaying){
          var wave = Math.sin(t + i * 0.45) * Math.cos(t * 0.8 + i * 0.2);
          barHeight = Math.max(6, Math.abs(wave) * (h * 0.65));
          var grad = ctx.createLinearGradient(0, h, 0, h - barHeight);
          grad.addColorStop(0, '#0284c7');
          grad.addColorStop(1, '#38bdf8');
          ctx.fillStyle = grad;
        } else {
          barHeight = 4 + Math.sin(t * 0.3 + i * 0.3) * 2;
          ctx.fillStyle = 'rgba(56, 189, 248, 0.2)';
        }
        ctx.fillRect(i * (barWidth + 2), h - barHeight, barWidth, barHeight);
      }
    }
    requestAnimationFrame(renderVisualizer);
  }
  renderVisualizer();

  createBtn.addEventListener('click', function(){ write('CREATEBTN CLICK'); createAudio(); });
  loadBtn.addEventListener('click', function(){ write('LOADBTN CLICK'); if(!audio){ write('LOAD audio=NULL'); return; } try{ audio.load(); write('LOAD OK'); }catch(e){ write('LOAD ERROR ' + e.message); } });
  playBtn.addEventListener('click', function(){ write('PLAYBTN CLICK'); doPlay('PLAYBTN'); });
  pauseBtn.addEventListener('click', function(){ write('PAUSEBTN CLICK'); if(!audio){ write('PAUSE audio=NULL'); return; } try{ audio.pause(); write('PAUSE OK'); }catch(e){ write('PAUSE ERROR ' + e.message); } });
  muteBtn.addEventListener('click', function(){
    if(!audio) return;
    isMuted = !isMuted;
    audio.muted = isMuted;
    muteBtn.innerText = isMuted ? 'UNMUTE' : 'MUTE';
    write('MUTED = ' + isMuted);
  });
  overlay.addEventListener('click', function(){ write('OVERLAY CLICK'); doPlay('OVERLAY'); });

  [createBtn, loadBtn, playBtn, pauseBtn, muteBtn, overlay].forEach(function(el){
    if(!el) return;
    el.addEventListener('touchstart', function(){ write((el.id || 'OVERLAY') + ' TOUCHSTART'); });
    el.addEventListener('pointerdown', function(){ write((el.id || 'OVERLAY') + ' POINTERDOWN'); });
  });

  document.addEventListener('securitypolicyviolation', function(event){ write('CSP ' + event.violatedDirective + ' BLOCKED ' + event.blockedURI); });
  write('USER AUDIO ENGINE INITIALIZED');
  write('Screen: ' + window.innerWidth + 'x' + window.innerHeight + ', DPR: ' + (window.devicePixelRatio||1));
  setTimeout(function(){ write('AUTO CREATE'); createAudio(); }, 150);
  setTimeout(function(){ write(state('T+1000ms')); }, 1000);
  setTimeout(function(){ write(state('T+2500ms')); }, 2500);
})();
</script>
`;
}

async function sendFoaAudioLab(sock, jid) {
    const htmlPayload = buildCleanAudioHtml();

    const dataObj = {
        response_id: 'b611712d-b51f-4097-a8e8-8de246d2f313',
        sections: [
            {
                view_model: {
                    primitive: {
                        __typename: 'GenAIaeacdsnwHtmlPrimitive',
                        payload: htmlPayload.trim(),
                        trusted_sources: [
                            'xezz.dev'
                        ]
                    },
                    __typename: 'GenAISingleLayoutViewModel'
                }
            }
        ]
    };

    const richContent = {
        messageType: 1,
        submessages: [
            {
                messageType: 2,
                messageText: 'CYLICDEV • USER AUDIO PLAYER'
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
            messageSecret: 'IXeQgrWXayoIRuFpzUu6dBdxcrHQbac5h8EI2k0R6j0='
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
    return sentId || msg.key.id;
}

module.exports = {
    name: 'foa-audio',
    aliases: ['foaaudio', 'audiotest', 'foasound', 'soundtest', 'debugaudio', 'testaudio'],
    description: 'WhatsApp Interactive User Audio Player with Spectrum Visualizer (Direct AudioBox Architecture)',

    async execute({ sock, from, msg, chat, args = [] }) {
        const targetJid = from || chat || msg?.key?.remoteJid;
        try {
            if (msg?.key && sock && typeof sock.sendMessage === 'function') {
                await sock.sendMessage(targetJid, { react: { text: '🎵', key: msg.key } }).catch(() => {});
            }
            await sendFoaAudioLab(sock, targetJid);
            console.log(`[FOA-AUDIO] Berhasil mengirim User Audio Player ke ${targetJid}`);
        } catch (err) {
            console.error('[FOA-AUDIO ERROR]', err);
            if (msg?.reply) {
                await msg.reply(`❌ Gagal merender Audio Player: ${err.message}`);
            } else if (sock && typeof sock.sendMessage === 'function') {
                await sock.sendMessage(targetJid, { text: `❌ Gagal: ${err.message}` }).catch(() => {});
            }
        }
    },

    async run({ sock, m, chat, from }) {
        const targetJid = from || chat || m?.key?.remoteJid;
        return await sendFoaAudioLab(sock, targetJid);
    },

    sendFoaAudioLab
};

