# Agentic AI-Driven Honeypot for Scam Detection & Threat Intelligence

An automated Telegram honeypot that detects financial scams, stalls attackers in-character using adaptive victim personas, extracts structured Indicators of Compromise (IOCs), enriches phishing URLs, auto-blocks confirmed scammers, and surfaces live telemetry in a React SOC console.

Built as a **B.E. Major Project** (team of 3, Dept. of AI & DS, Global Academy of Technology, Bengaluru).

---

## Architecture

![Agentic AI Honeypot System Architecture](docs/architecture.png)

```text
Telegram Attacker
      │
      ▼
n8n Workflow (Docker + ngrok webhook)
      │  POST /api/honeypot/incoming (safe JSON.stringify body)
      ▼
Node.js / Express Backend
  ├─ KnownContact Whitelist Bypass (forwards trusted senders to operator)
  ├─ /start & /reset Command Cleanup (wipes Conversation + AttackerProfile)
  ├─ Automated Firewall (atomic $inc drop counter for blocked senders)
  └─ Per-Chat Promise Serializer (prevents burst race conditions)
      │
      ▼
LangGraph Stateful Agent (agent/src/graphGroq.js)
  ├─ Groq LPU (openai/gpt-oss-20b, JSON mode, 15 s timeout, 429 backoff)
  ├─ Smart Silent Mode (scamScore <= 2 → no reply)
  ├─ 3 Locked Indian-English Personas (Kamla Devi / Rohan Sharma / Rajesh Gupta)
  ├─ 5-Stage Stalling Progression (up to 12 turns; early close after turn 6)
  └─ Quality Guards: English-only rewrite, Jaccard anti-repeat, live IOC awareness
      │
      ▼
Anti-Fingerprinting + Forensic Extraction + Enrichment
  ├─ Gaussian Typing Delay (Box-Muller, 3.8–22.0 s scaled by message length)
  ├─ Token-Masked Typo Injection (never mutates URLs, UPI IDs, or phones)
  ├─ 2-Tier Indian UPI Regex + upi://pay QR/OCR Text Parser + Parallel LLM Extraction
  └─ URLhaus (Abuse.ch) Lookup + Domain Heuristics (TLDs, subdomains, IPv4)
      │
      ▼
MongoDB Atlas (Conversations · AttackerProfiles · KnownContacts)
      │
      ▼
React + Vite SOC Console (10 s polling, AbortController)
```

---

## Key Features

- **Autonomous Triage & Smart Silent Mode**: Scores inbound messages `0–10` in a single Groq JSON pass; neutral greetings (`score <= 2`) stay silent so cover isn't blown.
- **3 Locked Personas & 5-Stage Stalling**: Routes scams to *Kamla Devi* (utility/KYC/authority threats), *Rohan Sharma* (job/task scams), or *Rajesh Gupta* (crypto/investment scams), locks the persona mid-chat, and advances through 5 stalling stages up to 12 turns with context-aware closing.
- **Anti-Fingerprinting & Reply Quality**: Length-dependent Gaussian typing delays (`3.8–22.0 s`), persona-tuned mobile typos (protecting IOCs from corruption), Jaccard similarity anti-repetition regeneration (`>= 0.50`), English-only guard, and live `knownIocs` tracking so the bot never asks twice for a UPI/bank account already sent.
- **Structured Threat Intelligence & Enrichment**: Combines parallel Groq extraction with deterministic regexes (2-tier Indian UPI handles, `upi://pay` deep-links, pre-decoded OCR text, digit-bounded `+91` phones, standalone `@handles`, cleaned HTTP(S) URLs) plus URLhaus API and domain heuristic risk scoring.
- **Automated Firewall & Concurrency Safety**: Per-chat async queue (`chatQueues`) serializes burst messages; confirmed scammers are permanently blocked with atomic drop counters.
- **React SOC Console**: Active/blocked summary metrics, search & status filters, per-turn scam score trajectory bars, multi-chat switcher, defanged phishing URLs (`hxxps://`, `[.]`) with 2-step open confirmation, real enrichment badges, copy buttons, JSON IOC export, whitelist CRUD (auto-unblocks on add), and 1-click block/unblock.

---

## Repository Structure

```text
Honeypot/
├── agent/                  # LangGraph state graph, personas, anti-fingerprinting & extractors
│   └── src/
│       ├── config/persona.js
│       ├── graphGroq.js           # Primary active engine (Groq LPU)
│       ├── graph*.js              # Legacy / fallback graphs (Gemini, Mistral, OpenRouter)
│       └── utils/                 # antiFingerprint.js, extractor.js, multimodalExtractor.js
├── backend/                # Express REST API, Mongoose models & URL enrichment
│   ├── .env.example
│   ├── server.js
│   └── src/
│       ├── app.js
│       ├── config/db.js
│       ├── controllers/honeypotController.js
│       ├── models/                # Conversation, AttackerProfile, KnownContact, sharedSchemas
│       ├── routes/honeypotRoutes.js
│       └── utils/threatEnricher.js
├── dashboard/              # React + Vite SOC Analyst Console
│   └── src/
│       ├── App.jsx
│       ├── KnownContactsPanel.jsx
│       └── index.css
├── docs/                   # Schemas, architecture diagram (PNG + Excalidraw) & benchmark notes
├── n8n/                    # Exported Telegram webhook workflow (telegram_honeypot_workflow.json)
├── scripts/                # Verification, simulation, metrics & evaluation scripts
│   ├── verify_upgrades.mjs
│   ├── evaluate_ieee_benchmark.mjs  # Local deterministic unit benchmark (not LLM accuracy)
│   ├── simulate_real_chat.mjs       # Multi-turn API simulator (electricity / job / QR+OCR)
│   ├── collect_live_metrics.mjs
│   ├── run_full_80_live_test.mjs    # Single-pass 80-sample live backend benchmark
│   └── run_real_evaluation.mjs
└── RUNNING.md              # Detailed Docker n8n + ngrok + Telegram setup guide
```

---

## Quick Start

> For full **Docker n8n + ngrok + Telegram** setup instructions, see [RUNNING.md](RUNNING.md).

### Prerequisites
- Node.js v18+
- MongoDB Atlas URI (or local MongoDB)
- [Groq API key](https://console.groq.com) (free tier supported)

### 1. Backend
```bash
cd backend
npm install
cp .env.example .env   # fill in MONGODB_URI and GROQ_API_KEY
npm run dev            # http://localhost:3000/health
```

### 2. Dashboard
```bash
cd dashboard
npm install
npm run dev            # http://localhost:5173
```

### 3. Local Tests (Optional)
```bash
node scripts/verify_upgrades.mjs
node scripts/simulate_real_chat.mjs electricity_scam
node scripts/simulate_real_chat.mjs qr_code_scam
```

---

## API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/api/honeypot/incoming` | Ingest message, run agent, extract/enrich IOCs, enforce firewall |
| `GET` | `/api/honeypot/alerts` | Paginated flagged attacker profiles (`?limit=100&skip=0`) |
| `GET` | `/api/honeypot/conversations` | List all conversation records |
| `GET` | `/api/honeypot/conversations/:chatId` | Full transcript, `turnScores`, and `threatEnrichment` |
| `POST` | `/api/honeypot/block-toggle` | Manually block or unblock a `senderId` |
| `GET` | `/api/honeypot/contacts` | List whitelisted known contacts |
| `POST` | `/api/honeypot/whitelist` | Whitelist a `senderId` (auto-unblocks if blocked) |
| `DELETE` | `/api/honeypot/contacts/:senderId` | Remove a contact from the whitelist |
| `GET` | `/health` | Server uptime and MongoDB connection status |

---

## Current Limitations

- **Academic prototype (no API auth)**: Intended for local/demo use; add auth, webhook secret verification, rate limiting, and Redis-backed queues before public deployment.
- **Pre-decoded QR/OCR**: `multimodalExtractor.js` parses decoded `upi://pay` URIs and OCR text passed in `qrPayload`/`textOCR`; raw image-buffer QR/OCR decoding in n8n is not bundled.
- **Channel & language scope**: Currently Telegram-only with English personas.
- **Evaluation scope**: Recorded multi-turn sessions and benchmarks use team-authored/synthetic test identifiers rather than live criminal operators.
