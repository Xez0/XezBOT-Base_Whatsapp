'use strict';

const fs = require('fs');
const path = require('path');
const { generateWAMessageFromContent } = require('@whiskeysockets/baileys');

// 1. Woman with blindfold Full 8.0s HD 480x270 video
const WOMAN_HD_8S_B64 = fs.existsSync(path.join(__dirname, '../../scratch/woman_hd_8s_b64.txt'))
    ? fs.readFileSync(path.join(__dirname, '../../scratch/woman_hd_8s_b64.txt'), 'utf8').trim()
    : (fs.existsSync(path.join(__dirname, '../../scratch/woman_micro_b64.txt'))
        ? fs.readFileSync(path.join(__dirname, '../../scratch/woman_micro_b64.txt'), 'utf8').trim()
        : '');

// 2. Poster image extracted from frame 1
const WOMAN_POSTER_B64 = fs.existsSync(path.join(__dirname, '../../scratch/woman_poster_b64.txt'))
    ? fs.readFileSync(path.join(__dirname, '../../scratch/woman_poster_b64.txt'), 'utf8').trim()
    : 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wCEABsbGxscGx4hIR4qLSgtKj04MzM4PV1CR0JHQl2NWGdYWGdYjX2Xe3N7l33gsJycsOD/2c7Z//////////////8BGxsbGxwbHiEhHiotKC0qPTgzMzg9XUJHQkdCXY1YZ1hYZ1iNfZd7c3uXfeCwnJyw4P/Zztn////////////////CABEIADUASAMBIgACEQEDEQH/xAAwAAADAQEBAQAAAAAAAAAAAAAAAwQBAgUGAQADAQEAAAAAAAAAAAAAAAAAAQIDBP/aAAwDAQACEAMQAAAAo7Q0GvlpkoM6g5O9aUMGvnu536dDTJ8q9BkzsBmp3pigSOfGdJt6ehzO2KayYRRs3Vp4oF52gGsANATAA0AX/8QAIBAAAgICAgIDAAAAAAAAAAAAAAECEgMRIVEQIgQTQf/aAAgBAQABPwBRXQoIUUYoIqiiKLo+tdFERyCyiyowzXJePZZGzYhMUhLseSMEuSE7L1Eyz7Ly/GKcjZjJcxZLHtLT5PjThBaMqjtTFIsWNkJlivtvxZKKSZYsX8KWiOQuXLFi5byiMjZs2bLM/8QAHREAAgICAwEAAAAAAAAAAAAAAREAAhAhEhMgYf/aAAgBAgEBPwCFqbjMZxaxE7rc0a6wsKGjNfhi9Of/xAAZEQADAQEBAAAAAAAAAAAAAAAAARESEDD/2gAIAQMBAT8AnIRERCGUZRlef//Z';

function buildExactUserVideoHtml() {
    return String.raw`
<style>
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
html,body{margin:0;padding:0;width:100%;background:transparent;color:#fff;font-family:Arial,Helvetica,sans-serif}
body{overflow:hidden}
.wrap{width:100%;max-width:620px;margin:0 auto;padding:7px}
.card{width:100%;overflow:hidden;padding:14px;border-radius:22px;background:linear-gradient(145deg,#171522 0%,#0d0c14 55%,#09090e 100%);border:1px solid rgba(255,255,255,.1)}
.header{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px}
.brand{display:flex;align-items:center;min-width:0}
.icon{display:flex;align-items:center;justify-content:center;width:44px;height:44px;margin-right:10px;border-radius:14px;background:linear-gradient(145deg,#8b7cff,#5140c9)}
.iconText{font-size:20px;font-weight:900}.eyebrow{color:#77738c;font-size:7px;font-weight:900;letter-spacing:1.7px}.title{margin-top:3px;font-size:17px;font-weight:900}
.ready{padding:7px 9px;border-radius:999px;background:rgba(103,230,165,.07);border:1px solid rgba(103,230,165,.2);color:#8ef2bc;font-size:7px;font-weight:900}
.videoBox{position:relative;display:block;width:100%;height:280px;min-height:280px;overflow:hidden;border-radius:15px;background:#000;border:1px solid rgba(255,255,255,.12)}
.videoBox video{position:absolute;z-index:5;inset:0;display:block;width:100%;height:100%;object-fit:contain;background:#000;visibility:visible;opacity:1}
.playOverlay{position:absolute;z-index:20;top:50%;left:50%;transform:translate(-50%,-50%);display:flex;align-items:center;justify-content:center;width:66px;height:66px;border-radius:50%;background:rgba(18,16,29,.94);border:1px solid rgba(255,255,255,.26);color:#fff;cursor:pointer}
.playOverlay.hidden{display:none}.playIcon{margin-left:4px;font-size:27px;font-weight:900}
.info{display:grid;grid-template-columns:repeat(3,1fr);gap:7px;margin-top:10px}.infoItem{padding:9px 5px;text-align:center;border-radius:10px;background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.06)}
.infoValue{font-size:9px;font-weight:900}.infoLabel{margin-top:3px;color:#686375;font-size:6px;font-weight:900;letter-spacing:1px}
.actions{display:flex;gap:8px;margin-top:10px}.actionButton{flex:1;display:flex;align-items:center;justify-content:center;min-height:38px;padding:10px 4px;border-radius:10px;border:1px solid rgba(255,255,255,.12);background:linear-gradient(135deg,#342b69,#211b45);color:#fff;font-size:8px;font-weight:900;cursor:pointer;user-select:none;-webkit-user-select:none}
.debugTitle{margin-top:11px;margin-bottom:5px;color:#8ef2bc;font-size:7px;font-weight:900;letter-spacing:1.2px}.debug{display:block;width:100%;min-height:130px;max-height:230px;overflow:auto;padding:10px;border-radius:11px;background:#071d11;border:1px solid #247c49;color:#72ff9e;font-family:monospace;font-size:7px;line-height:1.5;white-space:pre-wrap;overflow-wrap:anywhere}.footer{padding-top:12px;text-align:center;color:#555163;font-size:6px;font-weight:900;letter-spacing:1.2px}
</style>
<div class="wrap"><div class="card">
  <div class="header"><div class="brand"><div class="icon"><span class="iconText">◈</span></div><div><div class="eyebrow">CYLICDEV MEDIA CENTER</div><div class="title">WOMAN BLINDFOLD HD VIDEO</div></div></div><div class="ready">HD 8S</div></div>
  <div id="videoBox" class="videoBox"><div id="overlayPlay" class="playOverlay" role="button"><span class="playIcon">▶</span></div></div>
  <div class="info">
    <div class="infoItem"><div class="infoValue">MP4 HD</div><div class="infoLabel">FORMAT</div></div>
    <div class="infoItem"><div class="infoValue">114 KB</div><div class="infoLabel">SIZE</div></div>
    <div class="infoItem"><div class="infoValue">8.0s FULL</div><div class="infoLabel">DURATION</div></div>
  </div>
  <div class="actions"><div id="createBtn" class="actionButton">CREATE</div><div id="loadBtn" class="actionButton">LOAD</div><div id="playBtn" class="actionButton">PLAY</div><div id="pauseBtn" class="actionButton">PAUSE</div><div id="stateBtn" class="actionButton">STATE</div></div>
  <div class="debugTitle">LIVE DOM / MEDIA DEBUG</div><div id="debug" class="debug">STARTING...</div>
  <div class="footer">FULL HD 8.0S → CREATEELEMENT → INSERTBEFORE → PLAY</div>
</div></div>
<script>
(function(){
  var debug=document.getElementById('debug');
  var box=document.getElementById('videoBox');
  var overlay=document.getElementById('overlayPlay');
  var createBtn=document.getElementById('createBtn');
  var loadBtn=document.getElementById('loadBtn');
  var playBtn=document.getElementById('playBtn');
  var pauseBtn=document.getElementById('pauseBtn');
  var stateBtn=document.getElementById('stateBtn');
  var video=null;
  var logs=[];
  var lastBucket=-1;

  function write(text){
    var now=new Date();
    var stamp=String(now.getHours()).padStart(2,'0')+':'+String(now.getMinutes()).padStart(2,'0')+':'+String(now.getSeconds()).padStart(2,'0')+'.'+String(now.getMilliseconds()).padStart(3,'0');
    logs.push(stamp+' '+text);
    if(logs.length>20) logs.shift();
    if(debug){debug.textContent=logs.join('\n');try{debug.scrollTop=debug.scrollHeight}catch(e){}}
  }

  function num(value){return typeof value==='number'&&isFinite(value)?value.toFixed(2):String(value)}
  function errorName(code){return code===1?'ABORTED':code===2?'NETWORK':code===3?'DECODE':code===4?'SRC_NOT_SUPPORTED':'UNKNOWN'}
  function state(prefix){
    if(!video) return prefix+' video=NULL';
    var err=video.error?video.error.code+'/'+errorName(video.error.code):'null';
    return prefix+' connected='+video.isConnected+' ready='+video.readyState+' net='+video.networkState+' paused='+video.paused+' ended='+video.ended+' t='+num(video.currentTime)+'/'+num(video.duration)+' size='+video.videoWidth+'x'+video.videoHeight+' err='+err;
  }

  function attachVideoEvents(){
    if(!video) return;
    ['loadstart','durationchange','loadedmetadata','loadeddata','canplay','canplaythrough','play','playing','pause','waiting','stalled','suspend','seeking','seeked','ended','emptied','abort','error'].forEach(function(name){
      video.addEventListener(name,function(){
        write('VIDEO '+name.toUpperCase());
        write(state('STATE'));
        if(name==='playing'&&overlay) overlay.classList.add('hidden');
        if(name==='pause'&&overlay&&!video.ended) overlay.classList.remove('hidden');
      });
    });
    video.addEventListener('timeupdate',function(){
      var bucket=Math.floor(video.currentTime*10);
      if(bucket!==lastBucket){lastBucket=bucket;write('TIMEUPDATE '+num(video.currentTime)+' paused='+video.paused)}
    });
  }

  function createVideo(){
    write('CREATE REQUEST');
    try{
      if(!box){write('FAIL videoBox=NULL');return null}
      var oldVideo=box.querySelector('video');
      if(oldVideo){try{oldVideo.pause()}catch(e){}oldVideo.remove();write('OLD VIDEO REMOVED')}
      video=document.createElement('video');
      write('createElement(video)='+(video?'OBJECT':'NULL'));
      if(!video){write('CREATE FAILED');return null}
      video.id='dynamicPlayer';video.controls=true;video.muted=true;video.autoplay=false;video.preload='auto';
      video.setAttribute('playsinline','');video.setAttribute('webkit-playsinline','');video.setAttribute('controls','');video.setAttribute('muted','');
      video.style.position='absolute';video.style.zIndex='5';video.style.top='0';video.style.left='0';video.style.width='100%';video.style.height='100%';video.style.display='block';video.style.objectFit='contain';video.style.background='#000';video.style.visibility='visible';video.style.opacity='1';
      var posterB64 = "${WOMAN_POSTER_B64}";
      if(posterB64){try{video.poster=posterB64;write('POSTER SET len='+video.poster.length)}catch(e){write('POSTER ERROR '+e.name+': '+e.message)}}else write('NO POSTER');
      attachVideoEvents();
      try{video.src="${WOMAN_HD_8S_B64}";write('SRC SET len='+video.src.length)}catch(e){write('SRC ERROR '+e.name+': '+e.message)}
      if(overlay&&overlay.parentNode===box){box.insertBefore(video,overlay);write('INSERTBEFORE OK')}else{box.appendChild(video);write('APPENDCHILD OK')}
      write('isConnected='+video.isConnected);write('parent='+(video.parentNode?video.parentNode.id:'NULL'));write('getById='+(document.getElementById('dynamicPlayer')?'YES':'NO'));write('box.querySelector(video)='+(box.querySelector('video')?'YES':'NO'));write('box.children='+box.children.length);
      try{video.load();write('video.load() CALLED')}catch(e){write('LOAD ERROR '+e.name+': '+e.message)}
      write(state('AFTER CREATE'));return video;
    }catch(e){write('CREATE FATAL '+(e.name||'Error')+': '+(e.message||String(e)));return null}
  }

  async function doPlay(source){
    write(source+' PLAY REQUEST');
    if(!video){write('video=NULL -> create');createVideo()}
    if(!video){write('PLAY ABORT video=NULL');return}
    write(state('BEFORE PLAY'));
    try{
      video.muted=true;
      var promise=video.play();
      write('play() result='+(promise?typeof promise.then:String(promise)));
      if(promise&&typeof promise.then==='function') await promise;
      write('PLAY PROMISE RESOLVED');
      write(state('AFTER PLAY'));
      if(overlay) overlay.classList.add('hidden');
    }
    catch(e){
      write('PLAY REJECTED '+(e.name||'Error')+': '+(e.message||String(e)));
      write(state('PLAY ERROR'));
    }
  }

  createBtn.addEventListener('click',function(){write('CREATEBTN CLICK');createVideo()});
  loadBtn.addEventListener('click',function(){write('LOADBTN CLICK');if(!video){write('LOAD video=NULL');return}try{video.load();write('LOAD OK');write(state('AFTER LOAD'))}catch(e){write('LOAD ERROR '+e.name+': '+e.message)}});
  playBtn.addEventListener('click',function(){write('PLAYBTN CLICK');doPlay('PLAYBTN')});
  pauseBtn.addEventListener('click',function(){write('PAUSEBTN CLICK');if(!video){write('PAUSE video=NULL');return}try{video.pause();write('PAUSE OK');write(state('AFTER PAUSE'))}catch(e){write('PAUSE ERROR '+e.name+': '+e.message)}});
  stateBtn.addEventListener('click',function(){write('STATEBTN CLICK');write(state('MANUAL'));write('videoBox='+(document.getElementById('videoBox')?'YES':'NO'));write('dynamicPlayer='+(document.getElementById('dynamicPlayer')?'YES':'NO'));write('queryVideo='+(box&&box.querySelector('video')?'YES':'NO'))});
  overlay.addEventListener('click',function(){write('OVERLAY CLICK');doPlay('OVERLAY')});
  [createBtn,loadBtn,playBtn,pauseBtn,stateBtn,overlay].forEach(function(el){if(!el)return;el.addEventListener('touchstart',function(){write((el.id||'OVERLAY')+' TOUCHSTART')});el.addEventListener('pointerdown',function(){write((el.id||'OVERLAY')+' POINTERDOWN')})});
  document.addEventListener('securitypolicyviolation',function(event){write('CSP '+event.violatedDirective);write('BLOCKED '+event.blockedURI)});
  write('SCRIPT EXECUTOU');write('videoBox='+(box?'YES':'NO'));write('overlay='+(overlay?'YES':'NO'));write('createElement='+typeof document.createElement);write('secure='+window.isSecureContext);
  setTimeout(function(){write('AUTO CREATE');createVideo()},150);
  setTimeout(function(){write(state('T+1000ms'))},1000);
  setTimeout(function(){write(state('T+2500ms'))},2500);
})();
</script>
`;
}

async function sendFoaVidLab(sock, jid) {
    const htmlPayload = buildExactUserVideoHtml();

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
                messageText: 'CYLICDEV • WOMAN BLINDFOLD HD VIDEO'
            }
        ],
        unifiedResponse: {
            data: Buffer.from(JSON.stringify(dataObj)).toString('base64')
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
    name: 'foa-vid',
    aliases: ['foavid', 'vidtest', 'foavideo', 'videotest', 'debugvid', 'testvid', 'womanvid'],
    description: 'Exact WhatsApp VideoBox Engine from Working Snippet with Woman Blindfold Full 8s HD Video',

    async execute({ sock, from, msg, chat, args = [] }) {
        const targetJid = from || chat || msg?.key?.remoteJid;
        try {
            if (msg?.key && sock && typeof sock.sendMessage === 'function') {
                await sock.sendMessage(targetJid, { react: { text: '🎬', key: msg.key } }).catch(() => {});
            }
            await sendFoaVidLab(sock, targetJid);
            console.log(`[FOA-VID] Berhasil mengirim Full 8s HD VideoBox ke ${targetJid}`);
        } catch (err) {
            console.error('[FOA-VID ERROR]', err);
            if (msg?.reply) {
                await msg.reply(`❌ Gagal merender VideoBox: ${err.message}`);
            } else if (sock && typeof sock.sendMessage === 'function') {
                await sock.sendMessage(targetJid, { text: `❌ Gagal: ${err.message}` }).catch(() => {});
            }
        }
    },

    async run({ sock, m, chat, from }) {
        const targetJid = from || chat || m?.key?.remoteJid;
        return await sendFoaVidLab(sock, targetJid);
    },

    sendFoaVidLab
};

