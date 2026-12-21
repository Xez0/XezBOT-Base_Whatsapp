# Services (`am`, `netflix`, `primevideo`, `crunchyroll`)

Command di folder ini (`am`, `netflix`, `primevideo`, `crunchyroll`) memakai mekanisme pengiriman pesan yang sama seperti `.tes-spr` (`src/commands/group/tes-spr.js`):
- Di grup tanpa flag: mengirim pesan khusus hanya untuk pengirim (`tes-spr -only`).
- Di grup dengan `-all`: mengirim tag personalisasi ke seluruh member (`tes-spr`).
