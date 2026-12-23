# Autonomous Honeypot Agent & Threat Extractor

The `agent/` package implements the LangGraph state machine, Groq LPU inference client, three adaptive Indian-English victim personas, anti-fingerprinting utilities, and deterministic + LLM IOC extractors.

## Primary State Graph (`src/graphGroq.js`)

```text
[START]
   │
   ▼
[processTurnNode] ──► Single-pass Groq JSON call (score, category, persona, shouldEnd, reply)
   │                  • Smart Silent Mode (scamScore <= 2 → reply: null)
   │                  • Persona lock across turns + 5 stalling stages (engagedTurnCount)
   │                  • Live knownIocs awareness + hard Jaccard anti-repeat (>= 0.50)
   │                  • English-only rewrite guard + token-masked typos + Gaussian delay
   ▼
[routeConversation]
   ├── turnCount < 12 AND !shouldEndEarly ──► [END]
   └── turnCount >= 12 OR shouldEndEarly  ──► [classificationNode]
                                                    │
                                                    ▼
                                              Full-transcript verdict,
                                              extractAllThreatIntel(),
                                              context-aware closing reply
                                                    │
                                                    ▼
                                                  [END]
```

## Modules

- **`src/config/persona.js`**: Pure Indian-English personas (`KAMLA_DEVI`, `ROHAN_SHARMA`, `RAJESH_UNCLE`), prompt-injection rules, `SCORING_PROMPT`, and `SCAM_CATEGORIES`.
- **`src/utils/antiFingerprint.js`**:
  - `calculateHumanDelayBreakdown()` / `calculateHumanDelay()` — length-scaled Box-Muller Gaussian delays (`3.8–22.0 s`, persona-calibrated speeds).
  - `injectHumanTypos()` — masks URLs, UPI IDs, emails, and phone numbers before introducing subtle English typos/shorthand; cleans accidental `..`.
- **`src/utils/extractor.js`**: Parallel Groq extraction (`10 s` timeout, 429 backoff) + 2-tier Indian UPI regex, `upi://pay` deep-link parsing, cleaned `http(s)://` URLs, standalone `@handles`, and digit-bounded `+91` phone normalization.
- **`src/utils/multimodalExtractor.js`**: Parses pre-decoded `qrPayload` (`upi://pay` / `https?://`) and `textOCR` strings into normalized `{ id, confidence, source }` records. *(Raw image decoding/OCR happens upstream.)*
- **`src/graph.js` / `graphMistral.js` / `graphOpenRouter.js`**: Legacy/fallback provider graphs kept for portability (`graphGroq.js` is the active engine).
