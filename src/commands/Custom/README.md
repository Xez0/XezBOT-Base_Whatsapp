# PANDUAN ARSITEKTUR & REGISTRI DINAMIS: FOLDER CUSTOM (XEZ TYPENAME ECOSYSTEM)

> [!NOTE]
> **DOKUMENTASI RESMI ARSITEKTUR KOMPONEN KUSTOM:**
> Berkas `README.md` ini berfungsi sebagai spesifikasi standar arsitektur tetap untuk seluruh modul Typename kustom ber-branding **Xez** di folder `src/commands/Custom/`.

---

## 1. Filosofi & Tujuan Folder Custom

Folder **`Custom`** (`src/commands/Custom/`) adalah direktori khusus yang mengimplementasikan varian kustom dari komponen visual WhatsApp / Meta AI dengan **Polymorphic GraphQL Typename kustom ber-prefix `Xez`**.

### Perbedaan dengan Folder `Original`:
- **`src/commands/Original/`**: Menyimpan 48 Typename asli Meta AI 1:1 sesuai DEX APK dan skema bawaan Meta (misal: `GenAIMarkdownTextUXPrimitive`, `GenAICodeUXPrimitive`).
- **`src/commands/Custom/`**: Menyimpan modul command dengan kustomisasi nama Typename, branding, tata letak, dan perilaku khusus untuk ekosistem **Xez Bot** (misal: `XezHeading`, `XezMarkdownText`, `XezCode`).

Setiap komponen di folder ini didesain agar tampil rapi di klien WhatsApp sekaligus menghasilkan representasi protocol yang bersih saat diinspeksi oleh engine decompiler/CRM.

---

## 2. Standar Perilaku Command

Semua modul command di folder `Custom/` mematuhi konvensi berikut:

1. **Self-Documenting (Pemanggilan Tanpa Argumen)**:
   - Contoh: `.XezHeading`
   - **Perilaku:** Mengirimkan **Menu Panduan & Penjelasan Lengkap** berisi deskripsi komponen, Typename yang dipakai, format pemanggilan, daftar level/opsi, serta contoh sintaks yang dapat langsung dicoba pengguna.
2. **Eksekusi Langsung dengan Parameter**:
   - Contoh: `.XezHeading Teks Judul` atau `.XezHeading 2 Sub Judul`
   - **Perilaku:** Langsung merender dan mengirimkan pesan visual WhatsApp dengan Typename kustom sesuai parameter yang diberikan.
3. **Showcase / Varian Lengkap (`all`)**:
   - Contoh: `.XezHeading all`
   - **Perilaku:** Merender seluruh tingkatan atau variasi komponen dalam satu pesan demonstrasi terstruktur.
4. **Strict Case-Sensitivity (Wajib Presisi)**:
   - Pemanggilan command wajib dalam format **PascalCase Eksak** (contoh: `.XezHeading` $\rightarrow$ **VALID & DIEKSEKUSI**).
   - Pemanggilan dengan huruf kecil (contoh: `.xezheading` $\rightarrow$ **DITOLAK / DIABAIKAN**).
   - Tidak menggunakan alias lowercase agar penamaan command tetap bersih, eksklusif, dan presisi.
5. **Isolasi Typename Kustom vs Original**:
   - Typename kustom (seperti `XezHeading{1-6}`) **HANYA** digunakan oleh command di folder `Custom/`.
   - Seluruh command original (seperti di folder `Original/`, `.#`, `.h`, dll.) **tetap 100% menggunakan Typename asli Meta AI** (`GenAIMarkdownTextUXPrimitive`).

---

## 3. Sistem Dynamic Registry (Open-Ended)

Engine `src/commands/handler.js` membaca folder `src/commands/Custom/` secara **otomatis dan dinamis** (`fs.readdirSync`) saat inisialisasi:
- Setiap berkas `.js` baru yang ditambahkan dengan format `{ name: 'NamaCommand', aliases: [...], execute: async (...) => {} }` akan langsung aktif tanpa perlu mendaftarkan command secara manual di `handler.js`.

---

## 4. Katalog Typename Kustom Xez (Roadmap & Status)

Berikut adalah daftar pemetaan Typename Meta AI ke varian kustom Xez:

### A. Typography & Headings
| Command | Typename Kustom | Typename Asal | Status |
| :--- | :--- | :--- | :--- |
| `.XezHeading` | `XezHeading1` s/d `XezHeading6` | `GenAIMarkdownTextUXPrimitive` | **AKTIF** |
| `.XezMarkdownText` | `XezMarkdownText` | `GenAIMarkdownTextUXPrimitive` | **AKTIF** |
| `.XezFOAText` | `XezFOAText` | `FOATextPrimitive` | **AKTIF** |
| `.XezMetadataText` | `XezMetadataText` | `GenAIMetadataTextPrimitive` | **AKTIF** |

### B. Code, Mathematics & Data Tables
| Command | Typename Kustom | Typename Asal | Status |
| :--- | :--- | :--- | :--- |
| `.XezCode` | `XezCode` | `GenAICodeUXPrimitive` | **AKTIF** |
| `.XezTable` | `XezTable` | `GenATableUXPrimitive` | **AKTIF** |
| `.XezLatex` | `XezLatex` | `GenAILatexUXPrimitive` | **AKTIF** |

### C. Entity, Media & Cards
| Command | Typename Kustom | Typename Asal | Status |
| :--- | :--- | :--- | :--- |
| `.XezCompactEntity` | `XezCompactEntity` | `GenAICompactEntityPrimitive` | **AKTIF** |
| `.XezProductCard` | `XezProductCard` | `GenAIProductItemCardPrimitive` | **AKTIF** |
| `.XezPost` | `XezPost` | `GenAIPostPrimitive` | **AKTIF** |
| `.XezReel` | `XezReel` | `GenAIReelPrimitive` | **AKTIF** |
| `.XezImagine` | `XezImagine` | `GenAIImaginePrimitive` | **AKTIF** |
| `.XezImage` | `XezImage` | `GenAIImagePrimitive` | **AKTIF** |
| `.XezVideo` | `XezVideo` | `GenAIVideoPrimitive` | **AKTIF** |
| `.XezSearchResult` | `XezSearchResult` | `GenAISearchResultPrimitive` | **AKTIF** |
| `.XezFileLink` | `XezFileLink` | `GenAIFileLinkPrimitive` | **AKTIF** |
| `.XezMap` | `XezMap` | `GenAIMapPrimitive` | **AKTIF** |
| `.XezReminder` | `XezReminder` | `GenAIReminderPrimitive` | **AKTIF** |

### D. Bot State, AI Progress & Reasoning
| Command | Typename Kustom | Typename Asal | Status |
| :--- | :--- | :--- | :--- |
| `.XezThinking` | `XezThinking` | `GenAIBotThinkingStatusPrimitive` | **AKTIF** |
| `.XezProgress` | `XezProgress` | `GenAIBotProgressStatusPrimitive` | **AKTIF** |
| `.XezChainOfThought` | `XezChainOfThought` | `GenAIChainOfThoughtStepPrimitive` | **AKTIF** |

### E. Interactive UI, Widgets & Suggestions
| Command | Typename Kustom | Typename Asal | Status |
| :--- | :--- | :--- | :--- |
| `.XezSuggestionPill` | `XezSuggestionPill` | `GenAIFollowUpSuggestionPillPrimitive` | **AKTIF** |
| `.XezFooterAction` | `XezFooterAction` | `GenAIFooterActionPrimitive` | **AKTIF** |
| `.XezActionList` | `XezActionList` | `GenAIActionListPrimitive` | **AKTIF** |
| `.XezDivider` | `XezDivider` | `GenAIDividerPrimitive` | **AKTIF** |
| `.XezSpacer` | `XezSpacer` | `GenAISpacerPrimitive` | **AKTIF** |
| `.XezTask` | `XezTask` | `GenAITaskPrimitive` | **AKTIF** |

### F. Layout ViewModels & Structural Sections
| Typename Kustom | Typename Asal | Fungsi |
| :--- | :--- | :--- |
| `XezSingleLayout` | `GenAISingleLayoutViewModel` | Kontainer kartu single standar |
| `XezHScrollLayout` | `GenAIHScrollLayoutViewModel` | Kontainer carousel horizontal scroll |
| `XezGridLayout` | `GenAIGridLayoutViewModel` | Kontainer matriks grid |
| `XezSection` | `GenAISection` | Wrapper root section payload |
