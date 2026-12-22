# Autonomous Honeypot Conversational Agent & Threat Extractor

The `agent/` module contains the LangGraph state machine, the Groq LPU inference engine, the deceptive *Kamla Devi* honeypot persona, and the 2-tier forensic threat extractor.

---

## Architecture & Workflow

```
[START]
   │
   ▼
[processTurnNode] (Groq LPU: Single-pass scam evaluation + Kamla Devi response generation)
   │
   ▼
[routeConversation]
   ├── If turnCount < 12 ──────────────────────────► [END] (Returns reply to stall scammer)
   └── If turnCount >= 12 (Max Stalling Reached) ──► [classificationNode]
                                                           │
                                                           ▼
                                                     [Final Classification & Threat Extraction]
                                                           │
                                                           ▼
                                                         [END]
```

---

## Core Components

### 1. `src/graphGroq.js`
- Powered by **Groq LPUs** using `openai/gpt-oss-20b` (15s timeout, 429 exponential backoff, resilient JSON parsing).
- **Single-Pass Evaluation**: Combines scam-likelihood scoring (0–10 scale), category classification, adaptive persona selection, and stalling dialogue generation in one Groq call.
- **Persona Lock & 5-Stage Progression**: Once a scam conversation starts, `activePersona` stays locked so the persona never flips mid-chat, and `stallingStage` progresses deterministically from Stage 1 (Hook) to Stage 5 (Disengagement at `turnCount >= 12`).
- **Persona-Consistent Disengagement**: Final goodbye messages match the active persona (*Kamla Devi*, *Rohan Sharma*, or *Rajesh Uncle*).
- **Smart Silent Mode**: If incoming message is a neutral greeting (`"Hi"`, `"Hello"`, `"test"`) with `scamScore <= 2`, sets `reply: null` to avoid blowing cover.

### 2. `src/config/persona.js` (3 Adaptive Personas)
- **`KAMLA_DEVI`**: 65-year-old retired schoolteacher in Jaipur (electricity bills, bank KYC, authority threats).
- **`ROHAN_SHARMA`**: 21-year-old engineering student in Delhi (part-time job, YouTube/review task scams).
- **`RAJESH_UNCLE`**: 52-year-old textile shopkeeper in Surat (crypto, forex, high-yield investment scams).
- Also exports `SCORING_PROMPT` and `SCAM_CATEGORIES` shared across graphs.

### 3. `src/utils/antiFingerprint.js`
- Computes Gaussian human typing latency (`3.8s – 22.0s`, persona-specific speeds) and injects Hinglish/English phonetic typos (`P = 0.22` in `graphGroq.js`).

### 4. `src/utils/extractor.js` & `src/utils/multimodalExtractor.js`
- **2-Tier Indian UPI Regex Engine**:
  - *Tier 1 (High Confidence)*: Verified Indian UPI PSP/bank handles (`@okaxis`, `@oksbi`, `@okhdfcbank`, `@okicici`, `@sbi`, `@axisbank`, `@ybl`, `@paytm`, `@upi`, `@axl`, `@ibl`, `@apl`, `@hdfcbank`, `@icici`, `@kotak`, etc.) plus `upi://pay?pa=...` deep-links.
  - *Tier 2 (Low Confidence)*: Catches unknown `@suffix` patterns while filtering out standard email domains.
- **Parallel LLM Extraction**: Extracts bank account numbers, IFSC codes, bank names, cards, HTTP(S) phishing links (stripping trailing punctuation), phone numbers (with digit boundaries), aliases, and standalone Telegram `@handles`.
- **Multi-Modal Text/URI Parser**: Parses pre-decoded `upi://pay` QR URIs and OCR text blocks (image-buffer decoding/OCR happens upstream).
