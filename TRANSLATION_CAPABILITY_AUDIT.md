# Knowledge Rescue — Translation Capability Audit

**Audit Date:** 2026-11-28
**Scope:** Strictly read-only inspection and isolated temporary testing inside `C:\Users\sampr\OneDrive\Desktop\Knowledge-Rescue-Antigravity`. Zero application source files, authentication/STT/PDF modules, or production SQLite data were modified.

---

## 1. Executive Summary

Knowledge Rescue currently performs **zero machine or dictionary-based full-text translation** in either direction across any of the **30 directional pairs** among English (`en`), Telugu (`te`), Hindi (`hi`), Tamil (`ta`), Kannada (`kn`), and Malayalam (`ml`).

What *is* implemented today is an **honest, non-fabricating multilingual capture, retrieval-hint, and Unicode PDF rendering pipeline**:

- **Worker Capture & Persistence:** Text entered or transcribed in any of the six configured Unicode scripts (`en`, `te`, `hi`, `ta`, `kn`, `ml`) is stored verbatim in SQLite without alteration.
- **No Translation Engine Installed:** The Python virtual environment contains no translation packages (`googletrans`, `deep_translator`, `argostranslate`, `transformers`, `translate`, `libretranslatepy`, `boto3`, `google.cloud.translate` all tested `not_installed`). `Settings.optional_translation_api_key` (`backend/app/core/config.py`) is an unused configuration placeholder monitored only by `/api/diagnostics`.
- **Honest Non-Translation Policy in PDFs & Assistant:** When a user requests `document_mode="english"` or `document_mode="bilingual"` for non-English guides, the backend does **not** translate worker statements or mislabel them as English; instead, it stamps a clear disclosure (`"Reviewed English translation is unavailable for original non-English worker statements (source language: ...)"`) and preserves the original wording verbatim.
- **Technical Keyword Hints Only (Not Translation):** Apprentice Assistant retrieval (`backend/app/services/assistant/retrieval.py`) includes a small curated keyword-expansion dictionary (`_CROSS_SCRIPT_CONCEPT_HINTS`) mapping ~35 common Indian-language workshop nouns/verbs (e.g., `క్లచ్` → `clutch`, `दरवाज़ा` → `door`, `ಬ್ಯಾಟರಿ` → `battery`) to canonical English search tokens so apprentices searching in native scripts can retrieve approved guides.

---

## 2. Translation Architecture & Relevant Files

| Layer | File Path | Key Symbols / Functions | Behavior Observed |
|---|---|---|---|
| Config & Diagnostics | `backend/app/core/config.py` | `Settings.optional_translation_api_key`, `enable_optional_ai` | Default empty `""` and `False`; never invoked by any translation service. |
| Config Diagnostics | `backend/app/core/diagnostics.py` | `get_optional_provider_statuses` | Reports `"Optional Cloud Translation"` (`provider_id="translation"`) as inactive unless key configured (unused at runtime). |
| Language Seed | `backend/app/db/init_db.py` | `_seed_languages` | Seeds `te`, `en`, `hi`, `ta`, `kn`, `ml` (plus `mr` Marathi on backend only). |
| Interview Prompts | `backend/app/services/adaptive_interview.py`, `trade_profiles.py` | `_select_question_text`, `KnowledgeFieldSpec.question_te` / `question_hi` | Prepends static `te` or `hi` core-slot question prefixes when `language_code` is `te` or `hi`; `ta`, `kn`, `ml` fall back cleanly to English interview prompts. |
| Assistant Retrieval | `backend/app/services/assistant/retrieval.py` | `_CROSS_SCRIPT_CONCEPT_HINTS`, `normalize_tokens` | Maps ~35 hardcoded Indic terms (`te`: 21, `hi`: 22, `ta`: 5, `kn`: 4, `ml`: 4) to English search stems; comment explicitly states *"Never treated as machine translation"*. |
| Assistant Response | `backend/app/services/assistant/responder.py` | `build_assistant_response` | For non-`en` queries, explicitly sets `language_note`: *"Approved guide sections are shown in their preserved original capture language without silent AI translation."* |
| PDF Request Schema | `backend/app/schemas/knowledge.py` | `PdfDocumentMode = Literal["original", "english", "bilingual"]` | Only accepts `"original"`, `"english"`, or `"bilingual"`. Target regional language selection (e.g., `"te"`, `"kn"`, `"ml"`) is not modeled and fails with HTTP `422`. |
| PDF Persistence | `backend/app/services/pdf/generator.py` | `generate_guide_pdf` | Passes `document_mode` to `render_guide_pdf_bytes`; persists `PdfDocument` keyed by `(guide_id, revision_number, document_mode, language_code)`. No translated text table exists. |
| PDF Rendering | `backend/app/services/pdf/templates.py` | `render_guide_pdf_bytes` | Hardcodes English UI labels/section headers in all modes; emits `"Language & Translation Notice"` in `"english"`/`"bilingual"` modes when `language_code != "en"` or non-ASCII text exists; renders original text verbatim. |
| PDF Font Shaping | `backend/app/services/pdf/fonts.py` | `FONT_FILES`, `ensure_fonts_registered`, `format_mixed_script_markup` | Registers 7 Noto Sans TTF fonts (`NotoSans`, `NotoSansBold`, `NotoSansTelugu`, `NotoSansDevanagari`, `NotoSansTamil`, `NotoSansKannada`, `NotoSansMalayalam`) with ReportLab `TTFont(..., shapable=True)` + `uharfbuzz`. |
| Frontend PDF UI | `frontend/src/pages/PdfPreviewPage.tsx` | `PdfPreviewPage`, `isTranslationNoticeNeeded` | Offers dropdown (`Original Language (...)`, `English`, `Bilingual (Original + English Labels)`) and displays `"Translation Availability Notice"` banner whenever `guide.language_code !== "en"` and mode is `"english"` or `"bilingual"`. |
| Frontend Language Policy | `frontend/src/utils/tradeTerminology.ts`, `frontend/src/pages/LanguageSelectionPage.tsx` | `LANGUAGE_CAPABILITIES` | Classifies `en` and `te` as `primary`, and `hi`, `ta`, `kn`, `ml` as `partial` UI/capture support. |
| Speech Recognition & TTS | `frontend/src/utils/voiceEngine.ts`, `hooks/useSpeechRecognition.ts`, `hooks/useSpeechSynthesis.ts` | `LANGUAGE_LOCALE_MAP`, `findVoiceForLocale` | Targets `en-IN`, `te-IN`, `hi-IN`, `ta-IN`, `kn-IN`, `ml-IN` via browser Web Speech APIs; never silently switches to English if regional voice is missing. |

---

## 3. Complete 6 × 6 Translation Support Matrix

Classification rules:
- **Verified:** Functional translation of complete technical sentences passed automated/PDF inspection.
- **Partial:** Partial word-level translation or static templates only.
- **Unsupported:** No functional translation exists.
- **Not tested:** Could not be executed.

| Source \ Target | English (`en`) | Telugu (`te`) | Hindi (`hi`) | Tamil (`ta`) | Kannada (`kn`) | Malayalam (`ml`) |
|---|---|---|---|---|---|---|
| **English (`en`)** | **Same-Language** *(preserved verbatim)* | **Unsupported** | **Unsupported** | **Unsupported** | **Unsupported** | **Unsupported** |
| **Telugu (`te`)** | **Unsupported** | **Same-Language** *(preserved verbatim)* | **Unsupported** | **Unsupported** | **Unsupported** | **Unsupported** |
| **Hindi (`hi`)** | **Unsupported** | **Unsupported** | **Same-Language** *(preserved verbatim)* | **Unsupported** | **Unsupported** | **Unsupported** |
| **Tamil (`ta`)** | **Unsupported** | **Unsupported** | **Unsupported** | **Same-Language** *(preserved verbatim)* | **Unsupported** | **Unsupported** |
| **Kannada (`kn`)** | **Unsupported** | **Unsupported** | **Unsupported** | **Unsupported** | **Same-Language** *(preserved verbatim)* | **Unsupported** |
| **Malayalam (`ml`)** | **Unsupported** | **Unsupported** | **Unsupported** | **Unsupported** | **Unsupported** | **Same-Language** *(preserved verbatim)* |

> **Summary:** **`0` of `30` directional cross-language translation pairs** are functional (`0` Verified, `0` Partial, `30` Unsupported).

---

## 4. Independent Four-Capability Breakdown by Language

| Language | 1. Speech-to-Text Recognition (Configured vs Physical Hardware) | 2. Text Translation | 3. PDF Text Rendering (Noto Sans + HarfBuzz Bitmap) | 4. Text-to-Speech Output (Configured vs Physical Hardware) |
|---|---|---|---|---|
| **English (`en` / `en-IN`)** | **Configured & Mock-Tested** (`en-IN` via Web Speech API; physical mic not tested) | Same-language preservation only; no translation to Indic languages | **Verified Visually & Extractable** (`NotoSans`, `NotoSansBold`, dark pixels `13,533`) | **Configured & Mock-Tested** (`en-IN`; physical speaker not tested) |
| **Telugu (`te` / `te-IN`)** | **Configured & Mock-Tested** (`te-IN`; browser/OS dependent; physical mic not tested) | **Unsupported** (retrieval keyword hints only for 21 words) | **Rendered Visually (`NotoSansTelugu`)** (`13,247` dark px), **minor trailing `.` glitch** + copy-paste glyph split | **Configured & Mock-Tested** (`te-IN` device voice lookup; refuses silent English fallback) |
| **Hindi (`hi` / `hi-IN`)** | **Configured & Mock-Tested** (`hi-IN`; browser/OS dependent; physical mic not tested) | **Unsupported** (retrieval keyword hints only for 22 words) | **Rendered Visually (`NotoSansDevanagari`) & Extractable** (`20,347` dark px) | **Configured & Mock-Tested** (`hi-IN`; device-dependent) |
| **Tamil (`ta` / `ta-IN`)** | **Configured & Mock-Tested** (`ta-IN`; browser/OS dependent; physical mic not tested) | **Unsupported** (retrieval keyword hints only for 5 words) | **Rendered Visually (`NotoSansTamil`)** (`23,748` dark px); copy-paste text extracts shaped glyph forms | **Configured & Mock-Tested** (`ta-IN`; device-dependent) |
| **Kannada (`kn` / `kn-IN`)** | **Configured & Mock-Tested** (`kn-IN`; browser/OS dependent; physical mic not tested) | **Unsupported** (retrieval keyword hints only for 4 words) | **Rendered Visually (`NotoSansKannada`)** (`23,290` dark px), **minor trailing `.` glitch** + copy-paste glyph split | **Configured & Mock-Tested** (`kn-IN`; device-dependent) |
| **Malayalam (`ml` / `ml-IN`)** | **Configured & Mock-Tested** (`ml-IN`; browser/OS dependent; physical mic not tested) | **Unsupported** (retrieval keyword hints only for 4 words) | **Rendered Visually (`NotoSansMalayalam`)** (`23,707` dark px); copy-paste text extracts shaped glyph forms | **Configured & Mock-Tested** (`ml-IN`; device-dependent) |

---

## 5. Evidence & Isolated Test Execution

### Test Command Used (Isolated Temporary SQLite Database)

Executed without touching production database or repository source files:

```powershell
Set-Location "C:\Users\sampr\OneDrive\Desktop\Knowledge-Rescue-Antigravity\backend"
.\.venv\Scripts\python.exe "C:\Users\sampr\.gemini\antigravity\brain\df651c63-6f01-4530-9266-3e6f3bc074f2\scratch\audit_probe.py"
```

Representative sentences tested across all five trades:
- **English (Motorcycle Mechanics):** *"The motorcycle engine is overheating because the cooling system is not functioning properly."*
- **Telugu (Motorcycle Mechanics):** *"కూలింగ్ సిస్టమ్ సరిగా పనిచేయకపోవడం వల్ల మోటార్‌సైకిల్ ఇంజిన్ ఎక్కువగా వేడెక్కుతోంది."*
- **Hindi (Electrical Work):** *"बाथरूम गीज़र चालू करते ही 30mA RCCB तुरंत ट्रिप हो जाती है।"*
- **Tamil (Carpentry):** *"மழைக்கால ஈரப்பதத்தால் கதவு கீழ் தாழ்ப்பாள் பகுதியில் வீங்கி உராய்கிறது."*
- **Kannada (Plumbing):** *"ಗೀಸರ್‌ನ ಬಿಸಿ ನೀರಿನ ಕೊಳವೆಯ ಹಿತ್ತಾಳೆ ಜಾಯಿಂಟ್‌ನಲ್ಲಿ ನಿರಂತರವಾಗಿ ನೀರು ತೊಟ್ಟಿಕ್ಕುತ್ತಿದೆ."*
- **Malayalam (Welding & Fabrication):** *"ഗാൽവനൈസ്ഡ് ഗേറ്റ് ഹിഞ്ചിലെ വിള്ളൽ സുരക്ഷിതമായി വെൽഡ് ചെയ്ത് ശരിയാക്കൽ."*

### Measured PDF Results Across All 3 Document Modes (`original`, `english`, `bilingual`)

| Language | `original` PDF Status & Bytes | `english` PDF Status & Bytes | `bilingual` PDF Status & Bytes | Unavailable-Translation Notice Emitted? | Actual Translation Performed? |
|---|---|---|---|---|---|
| `en` | `200 OK` / `33,208 B` / `2 pp` | `200 OK` / `33,213 B` / `2 pp` | `200 OK` / `33,213 B` / `2 pp` | `False` (`en` source) | N/A (all English) |
| `te` | `200 OK` / `58,005 B` / `2 pp` | `200 OK` / `58,128 B` / `2 pp` | `200 OK` / `58,151 B` / `2 pp` | `True` in `english` & `bilingual` | **None** (Telugu preserved verbatim) |
| `hi` | `200 OK` / `53,318 B` / `2 pp` | `200 OK` / `53,451 B` / `2 pp` | `200 OK` / `53,472 B` / `2 pp` | `True` in `english` & `bilingual` | **None** (Hindi preserved verbatim) |
| `ta` | `200 OK` / `55,364 B` / `2 pp` | `200 OK` / `55,506 B` / `2 pp` | `200 OK` / `55,526 B` / `2 pp` | `True` in `english` & `bilingual` | **None** (Tamil preserved verbatim) |
| `kn` | `200 OK` / `59,111 B` / `2 pp` | `200 OK` / `59,238 B` / `2 pp` | `200 OK` / `59,262 B` / `2 pp` | `True` in `english` & `bilingual` | **None** (Kannada preserved verbatim) |
| `ml` | `200 OK` / `56,709 B` / `2 pp` | `200 OK` / `56,837 B` / `2 pp` | `200 OK` / `56,855 B` / `2 pp` | `True` in `english` & `bilingual` | **None** (Malayalam preserved verbatim) |

All 18 PDF download (`/api/pdfs/{id}/download`) and preview (`/api/pdfs/{id}/preview`) endpoints returned HTTP `200 OK`, with zero replacement characters (`\ufffd`, `\u25a1`) found in text streams.

### Fallback Verification Outcomes

1. **Requesting translation into a regional target language (e.g., `"document_mode": "te"`):** Rejected cleanly at validation with HTTP `422`: `"Input should be 'original', 'english' or 'bilingual'"`.
2. **Creating a guide with an unknown source language (`"language_code": "xx"`):** Rejected cleanly with HTTP `404` because `language_code` is checked against the seeded `languages` table (`en`, `te`, `hi`, `ta`, `kn`, `ml`, `mr`).
3. **Requesting `english` or `bilingual` on non-English guides:** Does **not** falsely claim translation; injects explicit non-translation disclosure notice and preserves original text untouched.
4. **Assistant cross-language query:** `_CROSS_SCRIPT_CONCEPT_HINTS` matches isolated root keywords (`క్లచ్`, `सॉकेट`, `மின்விசிறி`, `ಬ್ಯಾಟರಿ`, `ബ്രേക്ക്`), returning original-language guide excerpts cleanly without fabricated translation.
   - Note: Complex regional symptoms lacking hardcoded hint words (e.g., Tamil/Kannada words not listed in those 4–5 entry maps) return zero hits (`is_refusal = True`).

---

## 6. Bugs, Rendering Findings & Limitations Discovered

1. **Trailing ASCII Punctuation Glyph Glitch After Indic HarfBuzz Runs (`backend/app/services/pdf/fonts.py`):**
   - **Visual Finding (Observed in Rendered PNG Bitmaps for `te` and `kn`):** In `format_mixed_script_markup`, ASCII characters (`ord(ch) < 128`) always switch `<font>` tags back to `NotoSans`. When an Indic sentence ends immediately in an ASCII period `.` (for example Telugu `వేడెక్కుతోంది.` or Kannada `ಬಿಸಿಯಾಗುತ್ತಿದೆ.`), switching from `NotoSansTelugu` / `NotoSansKannada` to `<font name="NotoSans">.</font>` inside a HarfBuzz-shaped (`style.shaping = True`) ReportLab paragraph produces a stray trailing glyph artifact (`⌈` on Telugu `.`, `ω` on Kannada `.`).
2. **Bilingual PDF Mode Duplicates Original Only:** `"bilingual"` renders identical content to `"english"` (single column, original language body + English section labels + unavailability banner), rather than parallel source + target text.
3. **Hardcoded English PDF Chrome in `"original"` Mode:** Even when a mechanic authors a guide completely in Telugu, Hindi, Tamil, Kannada, or Malayalam and exports `"original"`, all PDF chrome, safety box banners, field labels, and headers remain strictly English (`Problem Description`, `Safety Precautions`, `Operating Conditions`).
4. **PDF Text-Extraction Mismatch on South Indian HarfBuzz-Shaped Fonts:** Visual bitmap rendering via `pypdfium2` draws all six scripts legibly, but `pypdf` / `pypdfium2.get_text_range()` text extraction from shaped South Indian Type0 CID fonts (`te`, `ta`, `kn`, `ml`) yields glyph-reordered codepoints that break naive Ctrl+F copy/search inside PDF viewers (unlike `hi` Devanagari and `en`, whose raw text extracted cleanly).
5. **Orphan Backend Language Seed (`mr`):** `backend/app/db/init_db.py` seeds Marathi (`mr`), but `frontend/src/utils/voiceEngine.ts` (`LANGUAGE_LOCALE_MAP`), `tradeTerminology.ts` (`LANGUAGE_CAPABILITIES`), and PDF font mapping have no Marathi frontend profile (`mr` defaults silently to `en-IN` in `getLocaleForLanguage`).
6. **Technical Safety Risk if Naive Auto-Translation Were Added Later:** Trade units (`30mA`, `20mm CPVC`, `16A`), negations (*"Never open hot"*, *"Do NOT touch energized circuits"*), and acronyms (`MCB`, `RCCB`, `SMAW`) would be hazardous if translated via an unreviewed translator without structured field locking and human Specialist/Reviewer verification.

---

## 7. Prioritized Recommendations

### Round 2 (Immediate, Low-Risk Honesty & Rendering Polish)
1. **Fix `fonts.py` Trailing ASCII Punctuation Shaping Glitch:** Keep terminal ASCII punctuation (`.`, `,`, `:`) attached safely or normalize shaping run boundaries in `format_mixed_script_markup` and visually re-verify Telugu/Kannada/Tamil/Malayalam PNG bitmaps.
2. **Rename Confusing `"english"` / `"bilingual"` PDF Labels in UI Copy Where Needed:** Clearly label `"english"`/`"bilingual"` as `"Preserve Original Content + English Section Headers (No AI Translation Yet)"` unless a reviewed translation column exists.
3. **Synchronize Language Lists (`mr`):** Either hide `mr` or document it cleanly as backend-seeded inactive until frontend/PDF support is tested.

### Round 3 (Real Translation Capability Architecture — Free / Self-Hostable & Human-Reviewed)
1. **Add Dedicated Reviewed Translation Schema (`GuideRevisionTranslation`):** Store `(revision_id, target_language_code, translated_fields_json, translator_source, review_status: draft|approved, reviewed_by_worker_id)` cleanly via Alembic/SQLite migration so original worker transcripts stay 100% immutable and human reviewers verify every safety warning, unit, and negation before apprentices can consume a translated guide.
2. **Integrate Local Offline Open-Weight Translation (e.g., IndicTrans2 / NLLB-200) or Opt-In Provider:** Support explicit source → target translation across all 6 languages (`en`, `te`, `hi`, `ta`, `kn`, `ml`) *strictly marked as unapproved draft until reviewed*, locking units/acronyms (`MCB`, `RCCB`, `CPVC`, `SMAW`, `mm`, `V`, `A`) as non-translatable tokens.
3. **True Side-by-Side Bilingual & Localized PDF Chrome:** Localize PDF section headings across all 6 languages for `"original"` mode, and render true parallel `"Source Language"` + `"Reviewed Target Language"` blocks in `"bilingual"` mode.
