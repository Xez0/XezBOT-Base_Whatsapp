# PANDUAN ARSITEKTUR & REGISTRI DINAMIS: FOLDER ORIGINAL (48 TYPENAMES ASLI META/WHATSAPP)

> [!WARNING]
> **READ-ONLY SPECIFICATION / ARSIP DOKUMENTASI RESMI:**
> Berkas `README.md` ini berfungsi sebagai spesifikasi standar arsitektur tetap untuk seluruh 48 modul Typename asli WhatsApp/Meta AI di folder `src/commands/Original/`.
> **FILE INI BERSIFAT READ-ONLY. JANGAN PERNAH DIUBAH ATAU DI-EDIT DI MASA MENDATANG AGAR INTEGRITAS ARSITEKTUR TETAP TERJAGA!**

---

## 1. Filosofi & Sumber Penemuan Typename

Folder **`Original`** (`src/commands/Original/`) adalah direktori khusus yang mengimplementasikan representasi 1:1 antarmuka pesan WhatsApp menggunakan **Typename Asli (Native Meta AI & Unified Response Schemas)** tanpa disederhanakan menjadi alias atau shortcut lokal.

### Sumber Data & Riset Forensik
Seluruh 48 Typename yang terdaftar dan diimplementasikan di sini diekstraksi secara mendalam melalui 4 kanal verifikasi tingkat rendah:
1. **DEX String Pool WhatsApp Messenger & Business APK**:
   Ekstraksi langsung dari berkas DEX Smali (`classes.dex` s/d `classes12.dex` pada `whatsapp_messenger_latest.apk`, `whatsapp_business_latest.apk`, dan `w4b_263474.apk`).
2. **Kompilasi Berkas WhatsApp Web Client (WA Bundles)**:
   Dekonstruksi skema GraphQL `__typename` pada berkas `bundle1.js`, `bundle2.js`, `bundle3.js`, dan `bundle4.js`.
3. **Protokol Protobuf Baileys & WhatsApp Multi-Device**:
   Audit pesan terstruktur pada `WAProto.proto` dan skema ekstensi pihak ketiga (3P).
4. **Log & Store Cache Runtime VPS**:
   Pemantauan respons live streaming dan payload `bot` stanza.

---

## 2. Aturan Perilaku Command & Strict Case-Sensitivity

Semua modul Typename di folder ini mematuhi aturan standar:

1. **Strict Case-Sensitivity (Besar-Kecil Huruf Wajib Eksak)**:
   - Pemanggilan dengan format PascalCase asli (misal: `.GenAICompactEntityPrimitive`) $\rightarrow$ **VALID & DIEKSEKUSI**.
   - Pemanggilan dengan format huruf kecil (misal: `.genaicompactentityprimitive`) $\rightarrow$ **DITOLAK / DIABAIKAN** (tidak memicu command).
2. **Self-Documenting (Pemanggilan Tanpa Argumen)**:
   - Contoh: `.GenAIBotThinkingStatusPrimitive`
   - **Output Wajib:** Mengirimkan **Menu Informasi & Panduan Command** yang bersih, rapi, dan profesional (tanpa simbol kotak/aneh), memuat deskripsi Typename, fungsi, serta sintaks sub-command yang valid.
3. **Pemanggilan Dengan Argumen Sub-command**:
   - Merender dan mengirimkan pesan native visual WhatsApp sesuai variasi yang diminta.
4. **Pemanggilan Dengan Argumen `all`**:
   - Mengirimkan seluruh variasi atau demonstrasi lengkap dari Typename tersebut.

---

## 3. Sistem Dynamic Registry (Open-Ended)

Engine pada `src/commands/handler.js` membaca folder `src/commands/Original/` secara **dinamis** saat bot dimuat (`fs.readdirSync`).
- Tidak ada batasan jumlah Typename.
- Setiap berkas `.js` baru yang ditambahkan dengan format `{ name: 'NamaTypename', execute: ... }` akan langsung aktif secara otomatis tanpa perlu registrasi manual ke file handler.

---

## 4. Katalog Lengkap 48 Typename Asli WhatsApp (Meta AI & FOA)

Berikut adalah daftar lengkap 48 Typename asli yang telah dibuat dan aktif:

### A. Entity & Media Cards (12 Typename)
1. `GenAICompactEntityPrimitive`: Kartu ringkas multi-entitas (profil, page, group, event, unv, media).
2. `GenAIProductItemCardPrimitive`: Kartu katalog produk e-commerce resmi Meta AI.
3. `GenAIPostPrimitive`: Kartu postingan feed media sosial dengan header profil dan cuplikan status.
4. `GenAIReelPrimitive`: Pratinjau video reels vertikal (9:16) dengan overlay badge durasi.
5. `GenAIImaginePrimitive`: Kartu visual hasil olah generative image Meta AI ("Imagine").
6. `GenAIImagePrimitive`: Tampilan kartu gambar AI langsung dengan container resolusi tinggi.
7. `GenAIVideoPrimitive`: Komponen video native Meta AI.
8. `GenAISearchResultPrimitive`: Kartu hasil perayapan web, berita, dan sitasi pencarian (V1).
9. `GenAISearchResultV2Primitive`: Kartu hasil pencarian web generasi kedua dengan multikartu sumber.
10. `GenAIFileLinkPrimitive`: Kartu pratinjau dokumen/berkas (PDF, ZIP, DOCX) dengan tombol unduh.
11. `GenAIMapPrimitive`: Kartu peta lokasi geografis dengan koordinat dan tombol navigasi.
12. `GenAIReminderPrimitive`: Kartu pengingat agenda jadwal dan kalender alert.

### B. Rich Content, Code & Mathematical UX (6 Typename)
13. `GenAIMarkdownTextUXPrimitive`: Format teks markdown berstruktur kaya (bold, quote, bullet, link, math).
14. `GenAICodeUXPrimitive`: Blok kode program dengan badge bahasa dan penyorotan sintaks native.
15. `GenATableUXPrimitive`: Tampilan matriks dan tabel grid perbandingan multi-kolom.
16. `GenAILatexUXPrimitive`: Rendering ekspresi dan formula ilmiah matematika LaTeX.
17. `GenAIMetadataTextPrimitive`: Catatan kaki (footnote), sitasi numerik, disclaimer, dan timestamp respons.
18. `FOATextPrimitive`: Tipografi teks native berbasis Facebook Open Arts (FOA).

### C. Bot State, AI Progress & Reasoning (3 Typename)
19. `GenAIBotThinkingStatusPrimitive`: Animasi shimmer text "sedang berpikir..." asli Meta AI (aman di-edit).
20. `GenAIBotProgressStatusPrimitive`: Indikator status progres bertahap dengan icon (SEARCH, WEB, AI).
21. `GenAIChainOfThoughtStepPrimitive`: Visualisasi langkah-langkah alur penalaran bertahap (Chain-of-Thought).

### D. Interactive Actions, Widgets & Extensibility (10 Typename)
22. `GenAIFollowUpSuggestionPillPrimitive`: Tombol kapsul (pill buttons) pertanyaan lanjutan interaktif.
23. `GenAIFooterActionPrimitive`: Bilah aksi footer respons bot (Like, Dislike, Copy, Share, Regenerate).
24. `GenAIActionListPrimitive`: Menu daftar pilihan aksi tindakan lanjutan yang dapat dipilih pengguna.
25. `GenAI3PExtWidgetPrimitive`: Widget aplikasi pihak ketiga (Header, Calendar Events, CTA, Toast Feedback).
26. `GenAIClippyWidgetPrimitive`: Widget asisten interaktif Clippy Meta AI dengan tombol opsi panduan.
27. `GenAIClippyFollowUpPrimitive`: Aksi tindak lanjut asisten cerdas Clippy setelah eksekusi.
28. `GenAIMetaSubsQuotaUpsellPrimitive`: Banner limitasi kuota komputasi harian dan penawaran langganan Meta AI Pro.
29. `GenAI3PAccountLinkingUpsellPrimitive`: Prompt dialog penautan akun pihak ketiga (Spotify, Google, dll.).
30. `GenAISportsWidgetPrimitive`: Widget skor pertandingan dan jadwal olahraga live (Sepak Bola, dll.).
31. `FOABloksPrimitive`: Payload antarmuka deklaratif Meta Bloks UI.

### E. Search Engine Internals & Advertising (3 Typename)
32. `GenAISearchPlannerStepsPrimitive`: Orkestrasi perayapan multi-sumber strategi pencarian bertingkat.
33. `GenAISearchPlannerStepSnippetPrimitive`: Cuplikan ringkasan ekstraksi data dari masing-masing langkah search.
34. `GenAISearchAdPrimitive`: Kartu iklan penelusuran bersponsor resmi Meta AI dengan domain pengiklan.

### F. Governance, Transparency & Low-Level Primitives (8 Typename)
35. `GenAILocationPermissionPrimitive`: Dialog permintaan izin akses lokasi geografis perangkat pengguna.
36. `GenAIP13NTransparencyPrimitive`: Pernyataan transparansi faktor personalisasi data AI.
37. `GenAIProfessionalConsentPrimitive`: Lembar persetujuan ketentuan komersial dan profesional AI.
38. `GenAIChainingSuggestionPrimitive`: Alur saran topik percakapan berantai Meta AI.
39. `GenAICommentPrimitive`: Kartu ulasan dan komentar analisis AI terhadap entitas.
40. `GenAIFilePrimitive`: Komponen transmisi berkas biner dan payload data terstruktur.
41. `GenAITimestampPlaceholderPrimitive`: Penanda waktu komputasi respons dengan latensi presisi tinggi.
42. `GenAIUXPrimitive`: Komponen dasar antarmuka UX tingkat rendah (base primitive).

### G. Structure & Layout ViewModels (6 Typename)
43. `GenAIDividerPrimitive`: Garis pemisah horizontal antar-seksi konten pesan.
44. `GenAISpacerPrimitive`: Pengatur jarak spasi vertikal antar-elemen komponen.
45. `GenAITaskPrimitive`: Komponen daftar checklist tugas / progres langkah kerja.
46. `GenAISingleLayoutViewModel`: Model pembungkus tata letak untuk elemen primitif tunggal.
47. `GenAIHScrollLayoutViewModel`: Model tata letak geser horizontal (carousel / slider multi-kartu).
48. `GenAIGridLayoutViewModel`: Model tata letak kisi grid 2D (multi-baris / multi-kolom).

---

## 5. Verifikasi & Integritas Sistem

- Seluruh 48 berkas command di dalam folder ini diverifikasi bebas error sintaksis menggunakan Node.js.
- Pengecekan strict case-sensitivity dieksekusi sebelum normalisasi huruf kecil di `src/commands/handler.js`.
- File dokumentasi ini adalah acuan arsitektur permanen.
