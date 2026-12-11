'use strict';

const fs = require('fs');
const path = require('path');
const { generateWAMessageFromContent } = require('@whiskeysockets/baileys');

function buildOfficialIconSystemHtml() {
    return String.raw`
<style>
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
html,body{margin:0;padding:0;width:100%;background:transparent;color:#fff;font-family:Arial,Helvetica,sans-serif}
body{overflow:hidden}
.wrap{width:100%;max-width:620px;margin:0 auto;padding:7px}
.card{width:100%;overflow:hidden;padding:14px;border-radius:22px;background:linear-gradient(145deg,#0e1320 0%,#090d17 55%,#05080f 100%);border:1px solid rgba(255,255,255,.1)}

/* HEADER */
.header{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px}
.brand{display:flex;align-items:center;min-width:0}
.brandIcon{display:flex;align-items:center;justify-content:center;width:44px;height:44px;margin-right:10px;border-radius:14px;background:linear-gradient(145deg,#3b82f6,#1d4ed8);flex-shrink:0;box-shadow:0 0 16px rgba(59,130,246,.4)}
.brandIcon svg{width:24px;height:24px;fill:#fff}
.eyebrow{color:#93c5fd;font-size:7px;font-weight:900;letter-spacing:1.7px}.title{margin-top:3px;font-size:16px;font-weight:900}
.readyBadge{display:flex;align-items:center;gap:4px;padding:6px 9px;border-radius:999px;background:rgba(59,130,246,.1);border:1px solid rgba(59,130,246,.3);color:#bfdbfe;font-size:7px;font-weight:900}

/* SEARCH BAR */
.searchBar{display:flex;align-items:center;gap:6px;background:#050811;border:1px solid #1e293b;border-radius:10px;padding:5px 8px;margin-bottom:8px}
.searchBar svg{width:14px;height:14px;stroke:#64748b;stroke-width:2;fill:none;flex-shrink:0}
.searchInput{flex:1;background:transparent;border:none;outline:none;color:#e2e8f0;font-size:8px;font-family:sans-serif}

/* LIBRARY FILTER TABS (FONTAWESOME / WEBICONS / UIICONS) */
.libNav{display:flex;gap:4px;margin-bottom:8px;background:#050811;padding:3px;border-radius:8px;border:1px solid #1e293b}
.libBtn{flex:1;padding:5px 2px;text-align:center;border-radius:6px;font-size:6.5px;font-weight:900;color:#94a3b8;cursor:pointer;user-select:none;-webkit-user-select:none}
.libBtn.active{background:linear-gradient(135deg,#2563eb,#1d4ed8);color:#fff}

/* STYLE CHIPS */
.styleBar{display:flex;gap:4px;margin-bottom:8px}
.styleChip{flex:1;padding:4px 2px;text-align:center;border-radius:6px;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.07);font-size:6px;font-weight:800;color:#94a3b8;cursor:pointer}
.styleChip.active{border-color:#60a5fa;color:#60a5fa;background:rgba(59,130,246,.1)}

/* COLOR ACCENT DOTS */
.colorBar{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px}
.colorDots{display:flex;gap:5px}
.colorDot{width:15px;height:15px;border-radius:50%;cursor:pointer;border:2px solid rgba(255,255,255,.2);transition:transform .15s}
.colorDot.active{border-color:#fff;transform:scale(1.2)}
.iconCountText{font-size:6.5px;color:#64748b;font-weight:800}

/* HERO INSPECTION CARD */
.heroCard{display:flex;align-items:center;justify-content:space-between;padding:10px;border-radius:14px;background:linear-gradient(135deg,rgba(37,99,235,.15),rgba(6,182,212,.08));border:1px solid rgba(59,130,246,.3);margin-bottom:10px}
.heroLeft{display:flex;align-items:center;gap:8px}
.heroSvgWrap{display:flex;align-items:center;justify-content:center;width:40px;height:40px;border-radius:11px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.1)}
.heroTitle{font-size:10px;font-weight:900;color:#fff}
.heroSub{font-size:6.5px;color:#93c5fd;margin-top:2px}
.libTag{display:inline-block;padding:1px 5px;border-radius:4px;background:#1e3a8a;color:#93c5fd;font-size:5.5px;font-weight:900;margin-top:2px}

/* ICON GRID */
.iconGrid{display:grid;grid-template-columns:repeat(4,1fr);gap:5px;margin-bottom:10px;max-height:160px;overflow-y:auto;padding-right:2px}
.iconItem{display:flex;flex-direction:column;align-items:center;justify-content:center;padding:8px 4px;background:#060a14;border:1px solid #1e293b;border-radius:10px;cursor:pointer;user-select:none;-webkit-user-select:none;transition:all .15s}
.iconItem:active{border-color:#60a5fa;background:rgba(59,130,246,.15);transform:scale(.95)}
.iconSvgWrap{width:24px;height:24px;display:flex;align-items:center;justify-content:center;margin-bottom:4px}
.iconItemName{font-size:6px;font-weight:800;color:#cbd5e1;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;width:100%}
.iconItemLib{font-size:5px;font-weight:800;color:#64748b;margin-top:1px}

/* CODE VIEWER */
.drawerHdr{display:flex;justify-content:space-between;align-items:center;margin-bottom:4px}
.drawerTitle{color:#93c5fd;font-size:7px;font-weight:900;letter-spacing:1px}
.btnCopy{background:linear-gradient(135deg,#2563eb,#1d4ed8);border:1px solid #60a5fa;border-radius:4px;color:#fff;font-size:6.5px;font-weight:900;padding:2px 7px;cursor:pointer}
.codeViewer{display:block;width:100%;min-height:75px;max-height:120px;overflow:auto;padding:8px;border-radius:10px;background:#02050c;border:1px solid #1e293b;color:#60a5fa;font-family:monospace;font-size:6.5px;line-height:1.4;white-space:pre-wrap;overflow-wrap:anywhere;-webkit-user-select:text!important;user-select:text!important}
.footer{padding-top:10px;text-align:center;color:#475569;font-size:6px;font-weight:900;letter-spacing:1.2px}
</style>

<div class="wrap"><div class="card">
  <!-- HEADER -->
  <div class="header">
    <div class="brand">
      <div class="brandIcon">
        <!-- FontAwesome Free Shield Vector -->
        <svg viewBox="0 0 512 512"><path d="M466.5 83.7l-192-80a48.15 48.15 0 0 0-36.9 0l-192 80C27.7 91.1 16 108.6 16 128c0 198.5 114.5 335.7 221.5 380.3 11.8 4.9 25.1 4.9 36.9 0C381.5 463.7 496 326.5 496 128c0-19.4-11.7-36.9-29.5-44.3zM256 448c-84.4-36.2-176-150.3-176-320l176-73.3L432 128c0 169.7-91.6 283.8-176 320z"/></svg>
      </div>
      <div>
        <div class="eyebrow">OFFICIAL ICON ENGINE</div>
        <div class="title">FONTAWESOME & WEBICONS</div>
      </div>
    </div>
    <div class="readyBadge">
      <span>OFFICIAL VECTORS</span>
    </div>
  </div>

  <!-- SEARCH BAR -->
  <div class="searchBar">
    <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
    <input type="text" id="searchInput" class="searchInput" placeholder="Cari icon (whatsapp, github, bolt, rocket, terminal, shield)..." oninput="filterIcons()">
  </div>

  <!-- LIBRARY TABS -->
  <div class="libNav">
    <div class="libBtn active" id="libAll" onclick="setLib('all')">🌟 SEMUA</div>
    <div class="libBtn" id="libFa" onclick="setLib('fa')">🔥 FONTAWESOME 6</div>
    <div class="libBtn" id="libWeb" onclick="setLib('web')">📐 WEBICONS / LUCIDE</div>
    <div class="libBtn" id="libUi" onclick="setLib('ui')">✨ UIICONS DUO</div>
  </div>

  <!-- STYLE CHIPS -->
  <div class="styleBar">
    <div class="styleChip active" id="stDefault" onclick="setStyle('default')">Solid / Default</div>
    <div class="styleChip" id="stDuo" onclick="setStyle('duo')">Duo-Tone</div>
    <div class="styleChip" id="stNeon" onclick="setStyle('neon')">Cyber Glow</div>
  </div>

  <!-- COLOR ACCENT PALETTE -->
  <div class="colorBar">
    <div class="colorDots">
      <div class="colorDot active" style="background:#60a5fa" onclick="setAccentColor('#60a5fa',this)"></div>
      <div class="colorDot" style="background:#34d399" onclick="setAccentColor('#34d399',this)"></div>
      <div class="colorDot" style="background:#a78bfa" onclick="setAccentColor('#a78bfa',this)"></div>
      <div class="colorDot" style="background:#fbbf24" onclick="setAccentColor('#fbbf24',this)"></div>
      <div class="colorDot" style="background:#f472b6" onclick="setAccentColor('#f472b6',this)"></div>
    </div>
    <div class="iconCountText" id="iconCountText">Showing official icons</div>
  </div>

  <!-- HERO PREVIEW -->
  <div class="heroCard">
    <div class="heroLeft">
      <div class="heroSvgWrap" id="heroSvgWrap"></div>
      <div>
        <div class="heroTitle" id="heroTitle">WhatsApp</div>
        <div class="heroSub" id="heroSub">Official FontAwesome 6 Free • SVG Vector</div>
        <div class="libTag" id="heroLibTag">FONTAWESOME 6</div>
      </div>
    </div>
    <button class="btnCopy" onclick="copySvgCode()">📋 Copy SVG</button>
  </div>

  <!-- ICON GRID -->
  <div class="iconGrid" id="iconGrid"></div>

  <!-- CODE VIEWER -->
  <div class="drawerHdr">
    <span class="drawerTitle">OFFICIAL SVG SOURCE CODE (READY TO COPY)</span>
  </div>
  <div id="codeViewer" class="codeViewer">// Sentuh icon di atas untuk melihat kode SVG asli...</div>

  <div class="footer">FONTAWESOME 6 • WEBICONS • UIICONS • 100% PURE SVG • ZERO EMOJI</div>
</div></div>

<script>
(function(){
  var iconGrid = document.getElementById('iconGrid');
  var codeViewer = document.getElementById('codeViewer');
  var heroSvgWrap = document.getElementById('heroSvgWrap');
  var heroTitle = document.getElementById('heroTitle');
  var heroSub = document.getElementById('heroSub');
  var heroLibTag = document.getElementById('heroLibTag');
  var searchInput = document.getElementById('searchInput');
  var iconCountText = document.getElementById('iconCountText');

  var currentLib = 'all';
  var currentStyle = 'default';
  var currentColor = '#60a5fa';
  var selectedIconIndex = 0;

  // OFFICIAL SVG PATHS DIRECTLY FROM FONTAWESOME 6 & WEBICONS / LUCIDE
  var ICONS = [
    // FONTAWESOME 6 BRANDS & SOLID
    { name: 'WhatsApp', lib: 'fa', viewBox: '0 0 448 512', path: '<path d="M380.9 97.1C339 55.1 283.2 32 223.9 32c-122.4 0-222 99.6-222 222 0 39.1 10.2 77.3 29.6 111L0 480l117.7-30.9c32.4 17.7 68.9 27 106.1 27h.1c122.3 0 224.1-99.6 224.1-222 0-59.3-25.2-115-67.1-157zm-157 341.6c-33.2 0-65.7-8.9-94-25.7l-6.7-4-69.8 18.3L72 359.2l-4.4-7c-18.5-29.4-28.2-63.3-28.2-98.2 0-101.7 82.8-184.5 184.6-184.5 49.3 0 95.6 19.2 130.4 54.1 34.8 34.9 56.2 81.2 56.1 130.5 0 101.8-84.9 184.6-186.6 184.6zm101.2-138.2c-5.5-2.8-32.8-16.2-37.9-18-5.1-1.9-8.8-2.8-12.5 2.8-3.7 5.6-14.3 18-17.6 21.8-3.2 3.7-6.5 4.2-12 1.4-32.6-16.3-54-29.1-75.5-66-5.7-9.8 5.7-9.1 16.3-30.3 1.8-3.7.9-6.9-.5-9.7-1.4-2.8-12.5-30.1-17.1-41.2-4.5-10.8-9.1-9.3-12.5-9.5-3.2-.2-6.9-.2-10.6-.2-3.7 0-9.7 1.4-14.8 6.9-5.1 5.6-19.4 19-19.4 46.3 0 27.3 19.9 53.7 22.6 57.4 2.8 3.7 39.1 59.7 94.8 83.8 35.2 15.2 49 16.5 66.6 13.9 10.7-1.6 32.8-13.4 37.4-26.4 4.6-13 4.6-24.1 3.2-26.4-1.3-2.5-5-3.9-10.5-6.6z"/>' },
    { name: 'GitHub', lib: 'fa', viewBox: '0 0 496 512', path: '<path d="M165.9 397.4c0 2-2.3 3.6-5.2 3.6-3.3.3-5.6-1.3-5.6-3.6 0-2 2.3-3.6 5.2-3.6 3-.3 5.6 1.3 5.6 3.6zm-31.1-4.5c-.7 2 1.3 4.3 4.3 4.9 2.6 1 5.6 0 6.2-2s-1.3-4.3-4.3-5.2c-2.6-.7-5.5.3-6.2 2.3zm44.2-1.7c-2.9.7-4.9 2.6-4.6 4.9.3 2 2.9 3.3 5.9 2.6 2.9-.7 4.9-2.6 4.6-4.6-.3-1.9-3-3.2-5.9-2.9zM244.8 8C106.1 8 0 113.3 0 252c0 110.9 69.8 205.8 169.5 239.2 12.8 2.3 17.3-5.6 17.3-12.1 0-6.2-.3-40.4-.3-61.4 0 0-70 15-84.7-29.8 0 0-11.4-29.1-27.8-36.6 0 0-22.9-15.7 1.6-15.4 0 0 24.9 2 38.6 25.8 21.9 38.6 58.6 27.5 72.9 20.9 2.3-16 8.8-27.1 16-33.7-55.9-6.2-112.3-14.3-112.3-110.5 0-27.5 7.6-41.3 23.6-58.9-2.6-6.5-11.1-33.3 2.6-67.9 20.9-6.5 69 27 69 27 20-5.6 41.5-8.5 62.8-8.5s42.8 2.9 62.8 8.5c0 0 48.1-33.6 69-27 13.7 34.7 5.2 61.4 2.6 67.9 16 17.7 25.8 31.5 25.8 58.9 0 96.5-58.9 104.2-114.8 110.5 9.2 7.9 17 22.9 17 46.4 0 33.7-.3 75.4-.3 83.6 0 6.5 4.6 14.4 17.3 12.1C428.2 457.8 496 362.9 496 252 496 113.3 383.5 8 244.8 8z"/>' },
    { name: 'Discord', lib: 'fa', viewBox: '0 0 640 512', path: '<path d="M524.5 69.8a1.5 1.5 0 0 0-.8-.7A485.1 485.1 0 0 0 404.1 32a1.8 1.8 0 0 0-1.9.9 337.5 337.5 0 0 0-14.9 30.6 447.8 447.8 0 0 0-134.4 0 309.5 309.5 0 0 0-15.1-30.6 1.9 1.9 0 0 0-1.9-.9A483.7 483.7 0 0 0 116.1 69.1a1.7 1.7 0 0 0-.8.7C39.1 183.7 18.2 294.7 28.4 404.4a2 2 0 0 0 .8 1.4A487.7 487.7 0 0 0 176 480a2 2 0 0 0 2.1-.7A348.2 348.2 0 0 0 208 440.9a1.9 1.9 0 0 0-1-2.6 321.2 321.2 0 0 1-45.9-21.9 1.9 1.9 0 0 1-.2-3.1c3.1-2.3 6.2-4.7 9.1-7.1a1.8 1.8 0 0 1 1.9-.3c96.2 43.9 200.4 43.9 295.5 0a1.8 1.8 0 0 1 1.9.2c3 2.4 6.1 4.8 9.1 7.2a1.9 1.9 0 0 1-.2 3.1 301.4 301.4 0 0 1-45.9 21.8 1.9 1.9 0 0 0-1 2.6c9.9 12.8 19.8 26.1 29.8 39.8a1.9 1.9 0 0 0 2.1.7A486 486 0 0 0 610.9 405.8a1.9 1.9 0 0 0 .8-1.4C623.7 277.6 590.9 167.5 524.5 69.8zM222.5 337.6c-29 0-52.8-26.6-52.8-59.2s23.4-59.2 52.8-59.2c29.7 0 53.3 26.8 52.8 59.2 0 32.6-23.4 59.2-52.8 59.2zm195.4 0c-28.9 0-52.8-26.6-52.8-59.2s23.4-59.2 52.8-59.2c29.7 0 53.3 26.8 52.8 59.2 0 32.6-23.3 59.2-52.8 59.2z"/>' },
    { name: 'Spotify', lib: 'fa', viewBox: '0 0 496 512', path: '<path d="M248 8C111.1 8 0 119.1 0 256s111.1 248 248 248 248-111.1 248-248S384.9 8 248 8zm114.6 357.7c-4.5 7.4-14.2 9.7-21.6 5.2-59.2-36.2-133.7-44.4-221.5-24.4-8.4 1.9-16.7-3.4-18.6-11.8s3.4-16.7 11.8-18.6c96-21.9 178.6-12.5 244.7 28 7.4 4.5 9.7 14.2 5.2 21.6zm30.5-67.9c-5.7 9.3-17.9 12.2-27.2 6.5-67.7-41.6-171-53.7-251.2-29.3-10.4 3.2-21.6-2.7-24.8-13.1s2.7-21.6 13.1-24.8c91.6-27.8 205.5-14.3 283.6 33.5 9.3 5.7 12.2 17.9 6.5 27.2zm2.7-70.8c-81.2-48.2-215.1-52.7-293-28.9-12.5 3.8-25.8-3.2-29.6-15.7s3.2-25.8 15.7-29.6c89.4-27.2 237.2-21.9 330.1 33.2 11.3 6.7 15 21.3 8.3 32.6-6.7 11.4-21.3 15.1-32.5 8.4z"/>' },
    { name: 'Bolt Lightning', lib: 'fa', viewBox: '0 0 384 512', path: '<path d="M0 256L224 0l-32 192h192L160 512l32-192H0z"/>' },
    { name: 'Fire Flame', lib: 'fa', viewBox: '0 0 448 512', path: '<path d="M159.3 5.4c7.8-7.3 19.9-7.2 27.7 .1c27.6 26 53.5 56.7 74.9 91.6c4.6 7.5 9 15.2 13.2 23c6.9-9.1 14.5-17.8 22.8-26c7.9-7.7 20.3-8.2 28.7-1.1c37.5 31.6 68.6 73 89.2 121.7c20.7 48.9 27.6 102.7 19.8 155.6c-7.9 53.1-34 101.8-74.1 138.6c-40.1 36.8-91.8 58.7-146.5 62.4c-54.8 3.7-109-10.9-153.6-41.5C18.1 498.4 0 450.4 0 398.9c0-51.5 18.1-99.5 51.3-138.8c33.2-39.3 78.4-66.9 129.4-78.3c-2.3-18.7-7.7-36.9-16-54.2c-8.4-17.4-19.3-33.6-32.5-48.2c-7.9-8.7-7.6-22 .8-30.4c8.4-8.4 21.7-8.7 30.4-.8c17.5 15.9 32.7 34.2 45.2 54.4c5.1 8.3 9.7 17 13.7 26.1c6.5-17.5 15.2-34.3 26-50.1c10.8-15.8 23.6-30.3 38.1-43.2c6.9-6.1 16.9-6.5 24.2-.8z"/>' },
    { name: 'Rocket Ship', lib: 'fa', viewBox: '0 0 512 512', path: '<path d="M505.1 19.1C503.8 13 499 8.2 492.9 6.9s-12.2 1.2-16.4 5.4l-66.5 66.5-12.7-12.7c-6.2-6.2-16.4-6.2-22.6 0s-6.2 16.4 0 22.6l12.7 12.7-37.4 37.4c-26.6-11.8-56.7-14.7-85.3-8.2l-47.5-47.5c-6.2-6.2-16.4-6.2-22.6 0s-6.2 16.4 0 22.6l47.5 47.5c-15.6 24.9-22.4 54.5-19.4 84.1l-144 144c-17.5 17.5-27.3 41.2-27.3 66s9.8 48.5 27.3 66l14.1 14.1c17.5 17.5 41.2 27.3 66 27.3s48.5-9.8 66-27.3l144-144c29.6 3 59.2-3.8 84.1-19.4l47.5 47.5c6.2 6.2 16.4 6.2 22.6 0s6.2-16.4 0-22.6l-47.5-47.5c6.5-28.6 3.6-58.7-8.2-85.3l37.4-37.4 12.7 12.7c6.2 6.2 16.4 6.2 22.6 0s6.2-16.4 0-22.6l-12.7-12.7 66.5-66.5c4.2-4.2 6.7-10.3 5.4-16.4z"/>' },
    { name: 'Shield Security', lib: 'fa', viewBox: '0 0 512 512', path: '<path d="M466.5 83.7l-192-80a48.15 48.15 0 0 0-36.9 0l-192 80C27.7 91.1 16 108.6 16 128c0 198.5 114.5 335.7 221.5 380.3 11.8 4.9 25.1 4.9 36.9 0C381.5 463.7 496 326.5 496 128c0-19.4-11.7-36.9-29.5-44.3zM256 448c-84.4-36.2-176-150.3-176-320l176-73.3L432 128c0 169.7-91.6 283.8-176 320z"/>' },
    { name: 'Terminal CLI', lib: 'fa', viewBox: '0 0 512 512', path: '<path d="M464 64H48C21.5 64 0 85.5 0 112v288c0 26.5 21.5 48 48 48h416c26.5 0 48-21.5 48-48V112c0-26.5-21.5-48-48-48zM96 144l96 80-96 80v-40l48-40-48-40v-40zm288 176H256v-32h128v32z"/>' },
    { name: 'Microchip CPU', lib: 'fa', viewBox: '0 0 512 512', path: '<path d="M448 128V96c0-17.7-14.3-32-32-32H320V32c0-17.7-14.3-32-32-32H224c-17.7 0-32 14.3-32 32v32H96C78.3 64 64 78.3 64 96v32H32C14.3 128 0 142.3 0 160v32c0 17.7 14.3 32 32 32h32v64H32c-17.7 0-32 14.3-32 32v32c0 17.7 14.3 32 32 32h32v32c0 17.7 14.3 32 32 32h96v32c0 17.7 14.3 32 32 32h64c17.7 0 32-14.3 32-32v-32h96c17.7 0 32-14.3 32-32v-32h32c17.7 0 32-14.3 32-32v-32c0-17.7-14.3-32-32-32h-32v-64h32c17.7 0 32-14.3 32-32v-32c0-17.7-14.3-32-32-32h-32zm-64 256H128V128h256v256zm-64-64H192V192h128v128z"/>' },
    { name: 'Code Source', lib: 'fa', viewBox: '0 0 640 512', path: '<path d="M392.8 1.2c-17-4.9-34.7 5-39.6 22l-128 448c-4.9 17 5 34.7 22 39.6 17 4.9 34.7-5 39.6-22l128-448c4.9-17-5-34.7-22-39.6zm-247.3 141.4l-112 112c-12.5 12.5-12.5 32.8 0 45.3l112 112c12.5 12.5 32.8 12.5 45.3 0s12.5-32.8 0-45.3L93.3 278.6l92.2-92.2c12.5-12.5 12.5-32.8 0-45.3s-32.8-12.5-45.3 0zm221 0c-12.5-12.5-32.8-12.5-45.3 0s-12.5 32.8 0 45.3l92.2 92.2-92.2 92.2c-12.5 12.5-12.5 32.8 0 45.3s32.8 12.5 45.3 0l112-112c12.5-12.5 12.5-32.8 0-45.3l-112-112z"/>' },
    { name: 'Lock Key', lib: 'fa', viewBox: '0 0 448 512', path: '<path d="M144 144v48H304V144c0-44.2-35.8-80-80-80s-80 35.8-80 80zM80 192V144C80 64.5 144.5 0 224 0s144 64.5 144 144v48h16c35.3 0 64 28.7 64 64V448c0 35.3-28.7 64-64 64H64c-35.3 0-64-28.7-64-64V256c0-35.3 28.7-64 64-64H80z"/>' },

    // WEBICONS / LUCIDE CORE (viewBox 0 0 24 24)
    { name: 'Database Stack', lib: 'web', viewBox: '0 0 24 24', isStroke: true, path: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/>' },
    { name: 'Cloud Sync', lib: 'web', viewBox: '0 0 24 24', isStroke: true, path: '<path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/>' },
    { name: 'Radar Network', lib: 'web', viewBox: '0 0 24 24', isStroke: true, path: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>' },
    { name: 'Sparkles', lib: 'web', viewBox: '0 0 24 24', isStroke: true, path: '<path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/>' },
    { name: 'Wifi Signal', lib: 'web', viewBox: '0 0 24 24', isStroke: true, path: '<path d="M5 12.55a11 11 0 0 1 14.08 0M1.42 9a16 16 0 0 1 21.16 0M8.53 16.11a6 6 0 0 1 6.95 0M12 20h.01"/>' },
    { name: 'Music Melody', lib: 'web', viewBox: '0 0 24 24', isStroke: true, path: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>' },
    { name: 'Activity Line', lib: 'web', viewBox: '0 0 24 24', isStroke: true, path: '<polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>' },
    { name: 'Settings Gear', lib: 'web', viewBox: '0 0 24 24', isStroke: true, path: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/>' },

    // UIICONS DUO-TONE VECTORS
    { name: 'User Profile', lib: 'ui', viewBox: '0 0 24 24', isStroke: true, path: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>' },
    { name: 'Bell Notification', lib: 'ui', viewBox: '0 0 24 24', isStroke: true, path: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>' },
    { name: 'Heart Pulse', lib: 'ui', viewBox: '0 0 24 24', isStroke: true, path: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>' },
    { name: 'Download Cloud', lib: 'ui', viewBox: '0 0 24 24', isStroke: true, path: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>' }
  ];

  function getSvgMarkup(icon, style, color){
    var vb = icon.viewBox;
    var glow = style === 'neon' ? 'filter="drop-shadow(0 0 6px ' + color + ')" ' : '';

    if(icon.lib === 'fa'){
      // Official FontAwesome Free SVG
      var fill = color;
      if(style === 'duo') fill = color + '; opacity: 0.85';
      return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + vb + '" width="24" height="24" fill="' + color + '" ' + glow + '>' + icon.path + '</svg>';
    } else {
      // Official WebIcons / Lucide / UIIcons SVG
      if(style === 'duo'){
        return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + vb + '" width="24" height="24" stroke="' + color + '" stroke-width="2" fill="' + color + '" fill-opacity="0.2" stroke-linecap="round" stroke-linejoin="round" ' + glow + '>' + icon.path + '</svg>';
      } else {
        return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + vb + '" width="24" height="24" stroke="' + color + '" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round" ' + glow + '>' + icon.path + '</svg>';
      }
    }
  }

  function renderGrid(filterQuery){
    iconGrid.innerHTML = '';
    var q = (filterQuery || '').toLowerCase().trim();
    var count = 0;

    ICONS.forEach(function(icon, index){
      if(currentLib !== 'all' && icon.lib !== currentLib) return;
      if(q && !icon.name.toLowerCase().includes(q) && !icon.lib.includes(q)) return;
      count++;

      var div = document.createElement('div');
      div.className = 'iconItem';
      var svgCode = getSvgMarkup(icon, currentStyle, currentColor);
      var libTag = icon.lib === 'fa' ? 'FontAwesome' : icon.lib === 'web' ? 'WebIcons' : 'UIIcons';

      div.innerHTML = '<div class="iconSvgWrap">' + svgCode + '</div><div class="iconItemName">' + icon.name + '</div><div class="iconItemLib">' + libTag + '</div>';
      div.onclick = function(){ selectIcon(index); };
      iconGrid.appendChild(div);
    });

    iconCountText.innerText = 'Showing ' + count + ' official icons';
  }

  function selectIcon(index){
    selectedIconIndex = index;
    var icon = ICONS[index];
    if(!icon) return;

    var libName = icon.lib === 'fa' ? 'FontAwesome 6 Free' : icon.lib === 'web' ? 'WebIcons / Lucide' : 'UIIcons Duo';
    heroTitle.innerText = icon.name;
    heroSub.innerText = 'Official ' + libName + ' • ' + icon.viewBox;
    heroLibTag.innerText = libName.toUpperCase();

    var svgCode = getSvgMarkup(icon, currentStyle, currentColor);
    heroSvgWrap.innerHTML = svgCode;

    // Format clean SVG code for copying
    var cleanSvg = svgCode.replace(/></g, '>\n  <').replace(/<\/svg>/, '\n</svg>');
    codeViewer.textContent = cleanSvg;
  }

  window.setLib = function(lib){
    currentLib = lib;
    document.querySelectorAll('.libBtn').forEach(function(b){ b.classList.remove('active'); });
    var map = { all: 'libAll', fa: 'libFa', web: 'libWeb', ui: 'libUi' };
    var activeBtn = document.getElementById(map[lib]);
    if(activeBtn) activeBtn.classList.add('active');
    renderGrid(searchInput.value);
    selectIcon(0);
  };

  window.setStyle = function(style){
    currentStyle = style;
    document.querySelectorAll('.styleChip').forEach(function(c){ c.classList.remove('active'); });
    var map = { default: 'stDefault', duo: 'stDuo', neon: 'stNeon' };
    var activeBtn = document.getElementById(map[style]);
    if(activeBtn) activeBtn.classList.add('active');
    renderGrid(searchInput.value);
    selectIcon(selectedIconIndex);
  };

  window.setAccentColor = function(color, el){
    currentColor = color;
    document.querySelectorAll('.colorDot').forEach(function(d){ d.classList.remove('active'); });
    if(el) el.classList.add('active');
    renderGrid(searchInput.value);
    selectIcon(selectedIconIndex);
  };

  window.filterIcons = function(){
    renderGrid(searchInput.value);
  };

  window.copySvgCode = function(){
    var text = codeViewer.textContent;
    var btn = document.querySelector('.btnCopy');
    if(navigator.clipboard && navigator.clipboard.writeText){
      navigator.clipboard.writeText(text).then(function(){
        btn.innerText = '✅ Copied!';
        setTimeout(function(){ btn.innerText = '📋 Copy SVG'; }, 2000);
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
      setTimeout(function(){ btn.innerText = '📋 Copy SVG'; }, 2000);
    }catch(e){ btn.innerText = '❌ Failed'; }
    document.body.removeChild(ta);
  }

  renderGrid('');
  selectIcon(0);
})();
</script>
`;
}

async function sendFoaIconLab(sock, jid) {
    const htmlPayload = buildOfficialIconSystemHtml();

    const dataObj = {
        response_id: 'b611712d-b51f-4097-a8e8-8de246d2f313',
        sections: [
            {
                view_model: {
                    primitive: {
                        __typename: 'GenAIaeacdsnwHtmlPrimitive',
                        payload: htmlPayload.trim(),
                        trusted_sources: [
                            'xezz.dev',
                            'cylic.dev',
                            'fontawesome.com'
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
                messageText: 'CYLICDEV • OFFICIAL FONTAWESOME & WEBICONS'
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
    name: 'foa-icon',
    aliases: ['foaicon', 'svgtest', 'vectorlab', 'icongallery', 'svgicon', 'debugicon', 'uiicons', '21dev', 'webicons', 'fontawesome', 'fa'],
    description: 'WhatsApp Official FontAwesome 6 & WebIcons Vector Engine (100% SVG, Zero Emoji)',

    async execute({ sock, from, msg, chat, args = [] }) {
        const targetJid = from || chat || msg?.key?.remoteJid;
        try {
            if (msg?.key && sock && typeof sock.sendMessage === 'function') {
                await sock.sendMessage(targetJid, { react: { text: '🎨', key: msg.key } }).catch(() => {});
            }
            await sendFoaIconLab(sock, targetJid);
            console.log(`[FOA-ICON] Berhasil mengirim Official FontAwesome/WebIcons ke ${targetJid}`);
        } catch (err) {
            console.error('[FOA-ICON ERROR]', err);
            if (msg?.reply) {
                await msg.reply(`❌ Gagal merender Vector Lab: ${err.message}`);
            } else if (sock && typeof sock.sendMessage === 'function') {
                await sock.sendMessage(targetJid, { text: `❌ Gagal: ${err.message}` }).catch(() => {});
            }
        }
    },

    async run({ sock, m, chat, from }) {
        const targetJid = from || chat || m?.key?.remoteJid;
        return await sendFoaIconLab(sock, targetJid);
    },

    sendFoaIconLab
};

