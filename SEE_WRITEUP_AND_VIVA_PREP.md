# SEE Assessment Guide: Project Write-Up & End-to-End Viva Q&A

**Project**: *Agentic AI-Driven Honeypot for Autonomous Scam Detection and Threat Intelligence Extraction* (`ADS23706`)  
**Institution**: Global Academy of Technology, Bengaluru — Dept. of AI & DS  
**Team**: Chaitanya A M (`1GA23AD011`) • Emmanuel Lara (`1GA23AD015`) • Naval C N (`1GA23AD034`)  
**Guide**: Dr. Ugranada Channabasava, Associate Professor, Dept. of AI & DS  
**Aligned with**: `Major_FINAL_Presentation_v4.pptx` & `Honeypot_Report_Final.pdf` (Chapter 8)

---

## PART 1 — Project Write-Up (To Write Individually)

Your teacher asked each student to individually write: **Abstract**, **Objectives**, **Methodology**, and **Conclusion**. Below is a clean, exam-length version you can write neatly on your answer sheets in ~10–15 minutes. *(Short bullet hints included at the end of each section if you run short on time/space.)*

---

### 1.1 Abstract

Messaging scams on Telegram and WhatsApp use fake utility bills, fake part-time jobs, and false investment offers to persuade victims into making instant UPI payments. Existing defenses such as spam filters and phishing classifiers only block or flag suspicious messages without collecting evidence, while traditional honeypots only observe network traffic passively. Neither interacts with the scammer or extracts actionable threat intelligence.

This project presents an **Agentic AI-Driven Honeypot** for autonomous scam detection and threat intelligence extraction. The system connects a Telegram bot to an Express.js backend through an n8n webhook workflow and persists records in MongoDB Atlas. Every inbound message is screened against a known-contact whitelist and an automated firewall, then scored from 0 to 10 and classified into a scam category by `openai/gpt-oss-20b` running on Groq LPUs. Benign greetings remain in **Smart Silent Mode** with no reply, while suspicious chats are engaged by one of three adaptive victim personas (*Kamla Devi*, *Rohan Sharma*, or *Rajesh Uncle*) selected according to the scam type. To reduce automated bot detection, an anti-fingerprinting layer adds message-length-dependent Gaussian typing delays (`3.8–22.0 s`), natural spelling mistakes, anti-repetition checking, and context-aware closing.

A forensic extractor combines parallel LLM extraction with two-tier Indian UPI regular expressions, standalone handle filtering, digit-bounded phone normalization, and a `upi://pay` QR URI / OCR text parser. Extracted HTTP(S) URLs are enriched via URLhaus (Abuse.ch) and local domain heuristics. Confirmed scammers are automatically blocked, and alerts, transcripts, score trajectories, and indicators are displayed on a React SOC dashboard. On an 80-message live benchmark (55 scams, 25 benign controls), the system achieved **98.75% accuracy**, **100.00% recall**, **98.21% precision** (`F1 = 0.99`), and **96.36% persona routing accuracy** (`53/55`) with a mean end-to-end latency of `4,797 ms`.

---

### 1.2 Objectives

1. **Scam Detection and Classification**: Detect incoming scam messages in real time and classify their scam type (electricity/bill threats, bank KYC freeze, job/task scams, crypto/investment fraud) using an LLM so that only suspicious chats are engaged and neutral greetings stay silent.
2. **Persona-Driven Interaction**: Engage scammers like a believable victim using three culturally tailored personas (*Kamla Devi*, *Rohan Sharma*, and *Rajesh Uncle*) selected by scam category, combined with human-like typing delays, natural spelling mistakes, and anti-repetition controls to evade bot detection.
3. **Threat Intelligence Extraction and Enrichment**: Sustain multi-turn stalling conversations to elicit actionable Indicators of Compromise (IOCs) including UPI IDs, bank accounts, IFSC codes, phone numbers, Telegram handles, phishing URLs, and pre-decoded UPI QR/OCR payloads, enriching URLs via URLhaus (Abuse.ch) and domain risk heuristics.
4. **Structured Output, Auto-Blocking, and Visualization**: Store normalized JSON threat intelligence records and conversation logs in MongoDB Atlas, automatically enforce firewall blocking on confirmed scammers, and present live alerts, transcripts, score trajectories, and manual override controls on a React SOC dashboard.

---

### 1.3 Methodology

The system follows a four-stage end-to-end pipeline:

1. **Ingest, Screen, and Score**:
   - Incoming Telegram messages are captured by an **n8n** workflow (exposed via ngrok) and forwarded via `POST /api/honeypot/incoming` to the **Node.js/Express** backend.
   - The backend validates the payload, checks the **`KnownContact` whitelist** (passing trusted friends/family straight to the operator), handles `/start` and `/reset` commands, and checks the **automated firewall** (`AttackerProfile.isBlocked`, atomically incrementing `blockedAttemptsCount` and silently dropping blocked senders).
   - A **per-chat concurrency serializer** (`chatQueues`) ensures burst messages from the same chat are processed strictly sequentially to avoid race conditions.
   - The message is scored `0–10` and classified into a scam category by **Groq LPU (`openai/gpt-oss-20b`)**. Neutral messages with `score ≤ 2` trigger **Smart Silent Mode** (`reply: null`).

2. **Persona Routing and Human-Like Engagement**:
   - A **LangGraph state machine** (`graphGroq.js`) maps the detected category to one of three personas:
     - *Kamla Devi* (65yo retired teacher) — utility bills, bank KYC, authority threats.
     - *Rohan Sharma* (21yo college student) — job offers, YouTube/review task scams.
     - *Rajesh Uncle* (52yo textile shopkeeper) — crypto, forex, high-return investment scams.
   - Once engaged, the persona is **locked** (`personaLocked`) so the voice never flips mid-chat.
   - The conversation progresses through **5 stalling stages** (Hook → Technical Friction → Staged Payment Failure → Verification/OTP Stall → Proper Closing) up to **12 turns**, with optional early disengagement after turn 6 when the scammer loops or turns abusive.
   - An **anti-fingerprinting layer** (`antiFingerprint.js`) computes length-dependent Gaussian typing delays (`T_delay = T_read + T_think + T_type + Jitter`, clamped to `3.8–22.0 s`), injects persona-tuned spelling mistakes (while protecting URLs, UPIs, emails, and phones from corruption), enforces pure English output, checks Jaccard similarity (`≥ 0.50`) to prevent repeated replies, and feeds already-extracted IOCs back into the prompt so the bot never asks twice for a payment ID already sent.

3. **Threat Intelligence Extraction and Enrichment**:
   - On every turn with `scamScore ≥ 6` and at final classification, `extractor.js` runs **parallel Groq JSON-mode extraction** alongside deterministic regex fallbacks:
     - **Two-tier Indian UPI regex**: Tier-1 (`high` confidence) matches verified PSP/bank handles (`@okaxis`, `@oksbi`, `@okhdfcbank`, `@okicici`, `@sbi`, `@axisbank`, `@ybl`, `@paytm`, `@icici`, `@hdfcbank`, etc.) and `upi://pay?pa=...` deep links; Tier-2 (`low` confidence) catches unknown handles while filtering out standard email domains.
     - **URL cleanup**: Captures strict `http(s)://` links and strips trailing punctuation.
     - **Phone & Handle parsing**: Digit-bounded Indian phone regex normalized to `+91XXXXXXXXXX` (prevents slicing bank accounts) and standalone `@handle` matching (excludes UPI suffixes).
   - `multimodalExtractor.js` parses pre-decoded `upi://pay` QR URIs and OCR text blocks into the same normalized schema.
   - `threatEnricher.js` inspects extracted HTTP(S) links against the **URLhaus (Abuse.ch)** API (5 s timeout) and scores suspicious TLDs (`.top`, `.xyz`, `.biz`, `.work`, `.online`, `.site`, etc.), deep subdomains, and raw IPv4 hosts.

4. **Persistence, Auto-Blocking, and SOC Dashboard**:
   - Sessions, per-turn scores (`turnScores`), persona telemetry, threat intelligence, and enrichment results are saved in **MongoDB Atlas** across three collections: `Conversations`, `AttackerProfiles`, and `KnownContacts`.
   - On disengagement of a confirmed scam, `AttackerProfile.isBlocked` is permanently set to `true`.
   - A **React + Vite SOC Dashboard** polls `/api/honeypot/alerts` every 10 seconds to display active/blocked counters, search and filters, per-turn scam score trajectory bars, defanged phishing URLs (`hxxps://`, `[.]`) with real enrichment badges, multi-turn chat transcripts with chat switcher, IOC JSON export, whitelist management, and 1-click block/unblock controls.

---

### 1.4 Conclusion

This project successfully designed and implemented an autonomous **Agentic AI-Driven Honeypot** that shifts cyber-fraud defense from passive message blocking to active engagement and forensic intelligence extraction. By combining low-cost Groq LPU inference (`openai/gpt-oss-20b`), a stateful LangGraph pipeline, three adaptive victim personas, Gaussian anti-fingerprinting delays, natural spelling mistakes, two-tier UPI/QR extraction, URLhaus enrichment, and automated firewall blocking with a React SOC dashboard, the system turns inbound scam messages into structured threat intelligence at zero marginal API cost.

Evaluation confirmed that all deterministic modules pass functional verification, the delay model differentiates personas realistically (`Rohan 12.5 s`, `Rajesh 16.6 s`, `Kamla 20.2 s` mean across 2,000 samples each), and the 80-message live benchmark reached **98.75% accuracy**, **100.00% recall**, **98.21% precision** (`F1 = 0.99`), and **96.36% persona routing accuracy** (`53/55`). Scripted multi-turn sessions sustained 4–7 turns per chat and extracted 5 unique test UPI IDs, 3 phishing URLs/deep-links, and 4 attacker aliases across 93 recorded conversations and 50 flagged profiles in MongoDB Atlas.

Future work includes expanding to WhatsApp and SMS, adding regional Indian languages (Hindi and Kannada), voice-call honeypots with speech-to-text/text-to-speech, automated upstream image-buffer QR/OCR decoding, evaluation on larger independently collected datasets with human believability studies, reinforcement learning to optimize stalling duration, and automated reporting to national cybercrime portals such as NCRP/I4C.

---

## PART 2 — End-to-End Viva Q&A (In Detail)

### Section A — Project Overview & Motivation

**Q1. What problem does your project solve?**  
Messaging scams on Telegram and WhatsApp (fake electricity bills, KYC freezes, YouTube task jobs, crypto Ponzi schemes) rely on real-time conversation to push victims into making UPI payments. Existing tools either **passively filter/block** messages (giving zero intelligence and costing the scammer nothing) or act as **network honeypots** (like Cowrie/SSH honeypots) that don't handle natural-language chat scams. Our system actively engages the scammer, wastes their time, extracts payment/phishing IOCs as structured JSON, and auto-blocks them.

**Q2. What is the difference between a traditional honeypot and an Agentic AI honeypot?**  
- Traditional/low-interaction honeypots simulate static ports or services (e.g., SSH, HTTP) and passively log probes.  
- Our **Agentic AI honeypot** perceives conversational intent, makes autonomous routing decisions (silent vs. engage, which persona, which stalling stage, when to exit), uses multi-turn memory, invokes extraction/enrichment tools, and updates firewall state dynamically.

**Q3. What is your project's key novelty / research gap?**  
No single prior system combined all four in one low-cost pipeline: (1) real-time scam detection & vector classification, (2) adaptive multi-persona conversational engagement with human-like anti-fingerprinting, (3) structured Indian-ecosystem IOC extraction (2-tier UPI + `upi://pay` QR URIs + URLhaus enrichment), and (4) automated blocking with a SOC console.

**Q4. What is the "economic cost asymmetry" formula in your paper?**  
`R = (ΔT_attacker × C_labor) / (ΔT_defender × C_compute)`. Scammers spend human time across multiple turns trying to close a fake victim, while our defender compute cost is nearly zero (free-tier Groq LPU + local regex/heuristic engines + open URLhaus API).

**Q5. Why focus specifically on Indian scams / UPI?**  
India's UPI ecosystem processes massive real-time P2P payments, and scammers use specific local patterns (Discom electricity cutoffs, SBI/HDFC KYC updates, NPCI `upi://pay` QR codes, Indian phone formats `+91`, Indian bank IFSC codes, and Telegram task jobs). Generic Western spam filters miss UPI handles and Indian phrasing.

---

### Section B — Architecture, n8n, Docker & ngrok

**Q6. Explain the complete end-to-end flow of one Telegram message.**  
1. Scammer sends message to our Telegram Bot.  
2. Telegram sends an HTTPS webhook POST through **ngrok** (`https://flatten-bounding-overpay.ngrok-free.dev`) to **n8n** running in Docker (`localhost:5678`).  
3. n8n's `Telegram Trigger` receives it and `Ingest Message (Express API)` sends `POST http://host.docker.internal:3000/api/honeypot/incoming` with a safe `JSON.stringify(...)` body.  
4. Express validates input, checks `KnownContact` whitelist, checks `/start`/`/reset`, checks `AttackerProfile` firewall blocklist, and queues the request in `chatQueues`.  
5. `runHoneypotAgent()` runs the LangGraph state machine (`graphGroq.js`) → calls Groq `openai/gpt-oss-20b` → gets score, category, persona, stalling reply, and early-end flag.  
6. If `score ≤ 2`, Smart Silent Mode returns `reply: null`. Otherwise anti-fingerprinting applies typos and calculates `humanDelayMs` (3.8–22.0 s).  
7. If `score ≥ 6` or conversation ends, `extractor.js` (+ `multimodalExtractor.js` if QR/OCR present) harvests IOCs, and `threatEnricher.js` enriches URLs via URLhaus + heuristics.  
8. Backend saves `Conversation` and upserts `AttackerProfile` in **MongoDB Atlas**.  
9. n8n checks `Is Known Contact?` → forwards to operator if whitelisted; otherwise checks `Should Send Reply?` (`Boolean(reply) && !isBlocked && !isCommand`) → waits `humanDelayMs / 1000` seconds → sends reply (or goodbye if `endConversation === true`) back to Telegram.  
10. The **React SOC Dashboard** polls `/api/honeypot/alerts?limit=200` every 10 seconds and displays the updated alert and transcript.

**Q7. Why do you use n8n instead of writing Telegram bot polling directly in Node.js?**  
n8n decouples the messaging channel from the core honeypot API. It gives visual workflow inspection, built-in Telegram webhook management, a `Wait` node for human typing delays, and makes it easy to swap or add channels (WhatsApp, email, Slack, or an upstream QR/OCR node) without rewriting backend code.

**Q8. Why is ngrok needed? What is a webhook?**  
A **webhook** is an HTTPS URL that Telegram calls automatically whenever a message arrives for your bot. Telegram's cloud servers cannot reach `http://localhost:5678` on your laptop, so **ngrok** creates a public HTTPS tunnel forwarding requests to Docker n8n on port `5678`.

**Q9. Why does n8n call `host.docker.internal:3000` instead of `localhost:3000`?**  
Inside a Docker container, `localhost` refers to the *container itself*, not your Windows laptop. Docker Desktop provides the special DNS name `host.docker.internal` to reach services (like our Express backend on port `3000`) running on the host machine.

**Q10. Why is `JSON.stringify(...)` used in the n8n HTTP Request node?**  
Previously, raw template string interpolation broke JSON whenever an attacker sent double quotes (`"`), backslashes (`\`), or newlines (`\n`). Wrapping the payload in `JSON.stringify({...})` guarantees valid JSON for every possible input.

**Q11. Why did you add the `Should Send Reply?` node in n8n?**  
Without it, Smart Silent Mode (`reply: null`, `endConversation: false`), blocked scammers (`isBlocked: true`, `reply: null`), and `/start`/`/reset` commands would still flow into the Telegram send node and send `null` (or fail with a Telegram API error).

**Q12. What happens if `ENABLE_LIVE_DELAY=true` AND the n8n Wait node is active?**  
You get a **double delay** (Express waits up to 22 s *and then* n8n waits up to 22 s = ~44 s!). So in our setup, `ENABLE_LIVE_DELAY=false` in `backend/.env`, letting n8n's `Wait` node handle the delay without blocking the Express HTTP connection.

---

### Section C — Backend, Concurrency, Database & Reliability

**Q13. Explain the per-chat concurrency serializer (`serializeChatRequest`). Why is it needed?**  
Scammers often send 2–3 messages rapidly in a burst. Without serialization, two concurrent HTTP requests for the same `chatId` would both read the old `turnCount` from MongoDB, overwrite each other's `turns[]` arrays, or lose `blockedAttemptsCount` increments. `chatQueues` is a `Map<chatId, Promise>` that chains requests for the *same* `chatId` sequentially while still allowing *different* chats to run in parallel.

**Q14. What is the limitation of an in-memory `chatQueues` Map?**  
It works cleanly in a single Node.js process (sufficient for our demo/academic prototype). For horizontal scaling across multiple backend instances, it would need a distributed lock/queue like Redis (BullMQ) or MongoDB atomic operations.

**Q15. What are your 3 MongoDB collections and their key fields?**  
1. **`KnownContacts`**: `senderId` (unique, indexed), `name`, timestamps.  
2. **`Conversations`**: `chatId` (unique, indexed), `senderId`, `senderName`, `turns[]` (`role`, `text`, `activePersona`, `humanDelayMs`, `timestamp`), `turnCount`, `turnScores[]` (`turnNumber`, `score`, `reasoning`, `timestamp`), `isScam`, `confidence`, `isConversationEnded`, `classificationReasoning`, `activePersona`, `scamCategory`, `stallingStage`, `simulatedHumanDelayMs`, `threatIntelligence`, `threatEnrichment`.  
3. **`AttackerProfiles`**: `senderId` (unique, indexed), `senderName`, `activePersona`, `scamCategory`, `isScam`, `isBlocked`, `blockReason`, `blockedAt`, `blockedAttemptsCount`, `lastBlockedAttempt`, `confidence`, `classificationReasoning`, `financialDetails` (`upiIds[]`, `bankAccounts[]`, `cards[]`), `links[]`, `threatEnrichment`, `attackerIdentifiers` (`phoneNumbers[]`, `aliases[]`, `handles[]`), `associatedChats[]`.

**Q16. Why separate `Conversations` and `AttackerProfiles`?**  
A repeat scammer may start multiple chat sessions (or archived sessions). `Conversations` keeps each chat's chronological transcript and per-turn scores, while `AttackerProfiles` aggregates all IOCs, firewall status, and `blockedAttemptsCount` per `senderId` across chats so the SOC dashboard shows one unified threat card per attacker.

**Q17. How do you ensure a scammer's `isScam` status doesn't accidentally flip back to `false`?**  
Monotonic scam state: once `conversation.isScam` becomes `true` on any turn with `score ≥ 6`, a quiet follow-up turn (e.g., `"ok wait"`) cannot flip it back to `false`. Only the final full-transcript `classificationNode` at disengagement can overturn it, and if it does, it also syncs any unblocked `AttackerProfile`.

**Q18. How does auto-blocking handle burst messages safely?**  
Inside the serializer, we use MongoDB's atomic `findOneAndUpdate` with `$inc: { blockedAttemptsCount: 1 }` and `$set: { isBlocked: true, lastBlockedAttempt: new Date() }`, preventing lost-update race conditions.

**Q19. What happens when a user is whitelisted after being blocked?**  
`POST /api/honeypot/whitelist` creates/updates the `KnownContact` AND automatically sets `isBlocked: false` on any matching `AttackerProfile` (`blockReason: 'Whitelisted by operator'`), preventing contradictory states.

**Q20. What does `/reset` vs `/start` do?**  
Both return `{ isKnownContact: false, isCommand: true, reply: null, endConversation: true }` so n8n does not leak them to the operator chat. `/reset` deletes **both** the `Conversation` and `AttackerProfile` for that sender (clean demo slate). `/start` deletes the `Conversation`, unlinks the `chatId` from `AttackerProfile.associatedChats`, and deletes the profile if no other chats remain.

**Q21. Why is there no authentication / API key on the Express endpoints?**  
This is intentionally scoped as a local academic demonstration prototype. For any real-world/public deployment, you would add API key/JWT authentication, Telegram/n8n webhook secret verification, strict CORS origins, rate limiting, and HTTPS. *(We still added 1 MB JSON body limits, basic headers like `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, strict input validation, and a global error handler.)*

**Q22. What happens if Groq API returns HTTP 429 (rate limit) or times out?**  
- `callGroq()` uses a **15-second `AbortSignal.timeout`** and **up to 5 retries with exponential backoff** (`4000 + attempt * 1500` ms) on HTTP 429.  
- `callExtractor()` uses a **10-second timeout** and **3 retries** on 429, logging errors cleanly.  
- If `processTurnNode` still fails, it returns `scamScore: 0, error: true, reply: null` so an API outage never falsely flags a benign sender as a scammer or corrupts `turnScores`.

**Q23. List your REST API endpoints.**  
- `POST /api/honeypot/incoming` — ingest message, run agent, extract/enrich IOCs, enforce firewall  
- `GET /api/honeypot/alerts?limit=100&skip=0` — paginated attacker profiles (dashboard uses `limit=200`)  
- `GET /api/honeypot/conversations` — list all conversations  
- `GET /api/honeypot/conversations/:chatId` — single transcript, `turnScores`, `threatEnrichment`  
- `POST /api/honeypot/block-toggle` — manually block/unblock a `senderId`  
- `GET /api/honeypot/contacts` — list whitelisted contacts  
- `POST /api/honeypot/whitelist` — whitelist a `senderId`  
- `DELETE /api/honeypot/contacts/:senderId` — remove from whitelist  
- `GET /health` — server uptime & MongoDB connection state  

---

### Section D — LangGraph, Groq LLM & Persona Engineering

**Q24. Why use LangGraph instead of a plain `fetch()` call to Groq?**  
LangGraph models the conversation as an explicit stateful directed graph (`START → processTurn → conditional route → classification → END`) with typed state reducers (`AgentState`: `messages`, `turnCount`, `engagedTurnCount`, `knownIocs`, `scamScore`, `activePersona`, `personaLocked`, `stallingStage`, `humanDelayMs`, `delayBreakdown`, `shouldEndEarly`, `threatIntelligence`, etc.). This makes routing, disengagement, retries, and future extensions (like RL policy nodes or dedicated tool nodes) clean and maintainable.

**Q25. Explain the "single-pass" design in `graphGroq.js`.**  
Instead of making two separate LLM calls per turn (one to score, one to reply), `processTurnNode` asks Groq in JSON mode (`response_format: { type: "json_object" }`) to return `scamScore`, `scamCategory`, `activePersona`, `scamReason`, `shouldEnd`, `endReason`, and `reply` in **one call** — halving latency and token usage.

**Q26. Why choose Groq (`openai/gpt-oss-20b`) instead of GPT-4 or Gemini?**  
- GPT-4 has higher cost and slower latency for continuous multi-turn baiting.  
- Groq LPUs (Language Processing Units) serve open-weights `openai/gpt-oss-20b` on a free tier (₹0 marginal API cost) with JSON mode support.  
- In our codebase we also keep legacy/fallback graphs (`graph.js` for Gemini, `graphMistral.js` for Mistral, `graphOpenRouter.js` for OpenRouter) showing provider portability.

**Q27. What is Smart Silent Mode and why is it important?**  
If an unknown sender says `"Hi"` or `"Hello"` with no scam intent (`scamScore ≤ 2`), the bot returns `reply: null` and stays completely silent. This avoids exposing the honeypot on casual greetings, saves API tokens, and avoids annoying real people who aren't yet whitelisted.

**Q28. How do the 3 personas work and why lock the persona?**  
- **Kamla Devi** (65yo retired teacher, Bengaluru): electricity bills, bank KYC, authority/fine threats.  
- **Rohan Sharma** (21yo engineering student): work-from-home, YouTube/review task scams.  
- **Rajesh Gupta / Rajesh Uncle** (52yo textile shopkeeper, Surat): crypto, forex, high-yield investment scams.  
Once the first scam turn happens, `personaLocked = true` is passed from MongoDB to LangGraph so the persona **never switches mid-conversation** (which would immediately blow cover).

**Q29. Explain the 5 stalling stages.**  
Computed from `engagedTurnCount` (so `"hi"` / `"hello"` don't advance stages!):  
1. **Stage 1** (`turns 1–2`): Natural initial reaction (do not ask for IFSC/UPI immediately!).  
2. **Stage 2** (`turns 3–4`): Technical friction / react to link or first payment ID.  
3. **Stage 3** (`turns 5–7`): Staged payment failure / limit error to elicit backup UPI or bank account.  
4. **Stage 4** (`turns 8–11`): Verification/OTP/accountant stall to capture official handles or phone numbers.  
5. **Stage 5** (`turn 12`, or early close after turn 6 if attacker loops/abuses): Context-aware persona-consistent closing message + final classification + auto-block.

**Q30. How did you prevent robotic AI replies? (Great viva highlight from real testing!)**  
1. **Hard anti-repetition guard**: Word-level Jaccard similarity (`replySimilarity()`) compares each draft against the last 4 bot replies. If similarity `≥ 0.50`, it deterministically rejects the draft and regenerates at `temperature: 0.95`.  
2. **Live IOC awareness**: Passes already-extracted `knownIocs` (plus an inline regex scan of the latest message) into the prompt so the bot **never asks again** for a UPI, link, or bank account the scammer already sent.  
3. **Pure English enforcement**: `containsHindi()` detects Devanagari script or romanized Hindi words and triggers a single automatic rewrite into natural Indian English.  
4. **Varied openings & tight length**: Short 1–2 lines (8–22 words), banning repetitive openers (`"Sir,"`, `"Bro,"`).  
5. **Context-aware closing**: Feeds the last 6 messages into the goodbye generator so the exit references the chat (e.g., phone at 2%, shop closing, lecture starting).  
6. **Prompt-injection & bot-probe defense**: Stays in character if asked `"Are you a bot/AI?"` or `"Ignore previous instructions"`.

*(Note if comparing against your submitted report: mention politely that the submitted report describes the original Hinglish prompt style, and you refined the live demo prompts to pure Indian English + hard anti-repetition + IOC awareness for clearer English evaluation.)*

**Q31. What temperature values do you use and why?**  
- **`0.82`** in `processTurnNode` (varied, natural replies without going off-topic).  
- **`0.95`** on anti-repeat regeneration (forces fresh phrasing).  
- **`0.10`** in `classificationNode` and `extractor.js` (deterministic, factual scam verdicts and JSON extraction).

---

### Section E — Anti-Fingerprinting Math & Code

**Q32. Explain the anti-fingerprinting delay formula.**  
`T_delay = clamp(T_read + T_think + T_type + Jitter, 3800 ms, 22000 ms)`  
- **`T_read`** = `min(incomingChars, 320) × readMsPerChar` (simulates reading the scammer's message).  
- **`T_think`** = Gaussian hesitation (e.g., finding glasses, worrying, checking passbook).  
- **`T_type`** = `replyChars × typeMsPerChar + wordCount × wordPause` (physical phone typing).  
- **`Jitter`** = probabilistic app-switching pause (opening PhonePe / checking SMS).  
Generated using the **Box-Muller transform** (`randomGaussian()`).

**Q33. Why do the 3 personas have different mean delays?**  
In 2,000 samples per persona (117-char inbound, 71-char reply):  
- **Rohan Sharma**: `12.5 s` (±1.9 s) — fast dual-thumb student typing.  
- **Rajesh Uncle**: `16.6 s` (±2.2 s) — cautious moderate typing.  
- **Kamla Devi**: `20.2 s` (±1.9 s, max 22.0 s) — slow single-finger elderly typing + high hesitation.  
The upper clamp (`22.0 s`) prevents Telegram webhook timeouts or impatient scammers leaving too quickly; the lower clamp (`3.8 s`) prevents instant robotic replies.

**Q34. How does typo injection avoid corrupting extracted IOCs or URLs?**  
Before applying spelling mistakes (`payment → paymnt`, `account → accont`, `failed → faild`, apostrophe drops, student shorthand `ur/rn/ss`), `injectHumanTypos()` masks all URLs, `upi://` links, email/UPI addresses, and phone numbers with `__PROT_i__` placeholders, mutates only safe prose words (capped at 1–2 edits), collapses accidental `..` (while keeping `...`), and restores the protected tokens untouched.

**Q35. Why did you remove the `/g` flag from `TYPO_REPLACEMENTS` regexes?**  
A module-level regex with `/g` keeps mutable `lastIndex` state across `.test()` calls, causing alternating false negatives across requests. Using non-global `/i` fixes the bug and ensures at most one occurrence per word is mutated.

---

### Section F — Forensic Extraction, QR/OCR & URLhaus Enrichment

**Q36. Why combine LLM extraction with regex fallbacks?**  
LLMs handle messy context well (e.g., identifying aliases, bank names, descriptions, or obfuscated text), while regex is **fast, deterministic, and guarantees zero hallucination** for structured formats like UPI IDs, URLs, and Indian phone numbers.

**Q37. Explain your two-tier UPI regex strategy.**  
- **Tier 1 (`high` confidence)**: Matches known Indian PSP/bank VPA handles (`@okaxis`, `@oksbi`, `@okhdfcbank`, `@okicici`, `@okpaytm`, `@sbi`, `@axisbank`, `@ybl`, `@paytm`, `@upi`, `@axl`, `@ibl`, `@apl`, `@hdfcbank`, `@icici`, `@kotak`, etc.) and `pa=` inside `upi://pay?...` deep links.  
- **Tier 2 (`low` confidence)**: Matches unknown `name@handle` tokens that do **not** end in email TLDs (`.com`, `.org`, `.net`, `.in`, `.edu`, `.gov`, etc.) so standard emails aren't misclassified as UPIs.

**Q38. How do you avoid confusing bank account numbers with phone numbers or UPI handles with Telegram handles?**  
- Phone regex uses digit lookbehind/lookahead boundaries: `(?<!\d)(?:\+91[\-\s]?)?[6-9]\d{4}[\-\s]?\d{5}(?!\d)` — so 10-digit chunks inside 16-digit bank accounts or cards are ignored, and `98765-43210` normalizes cleanly to `+919876543210` (deduplicated!).  
- Telegram handle regex checks that `@` is preceded by start-of-string/whitespace/punctuation (not an email username) and filters out known UPI suffixes like `@axisbank` or `@okaxis`.  
- URL regex keeps strictly `http(s)://` links and strips trailing punctuation (`.` / `,` / `)`).

**Q39. Be honest: does `multimodalExtractor.js` decode PNG/JPG QR images directly?**  
No. It deterministically parses **pre-decoded** `upi://pay?pa=...&pn=...&am=...&mc=...` QR deep-link strings (`qrPayload`) and OCR text strings (`textOCR`) into the normalized `{ id, confidence, source, metadata }` schema and also extracts HTTP(S) URLs from OCR text. Actual image-buffer decoding and OCR are designed as an upstream step (e.g., an n8n image/QR/OCR node) and listed under limitations/future work in Chapter 8.9.

**Q40. How does `threatEnricher.js` score and enrich URLs?**  
1. Queries **URLhaus (Abuse.ch)** API (`POST https://urlhaus-api.abuse.ch/v1/url/`, 5 s timeout, optional `URLHAUS_AUTH_KEY`). If listed, flags `isKnownMalicious: true` and `isHighRisk: true`.  
2. Runs local domain heuristics even if offline: suspicious TLDs (`.tk`, `.ml`, `.ga`, `.cf`, `.gq`, `.top`, `.xyz`, `.buzz`, `.work`, `.click`, `.loan`, `.biz`, `.site`, `.online`, `.info`, `.zip`, `.mov`, `.ru` = **+4**), deep subdomains `> 3` labels (**+2**), valid IPv4 raw host (**+4**). Any `riskScore ≥ 4` is flagged `isHighRisk: true`.  
3. Accepts both `threatIntel.links` and legacy `threatIntel.phishingUrls` and stores results on both `Conversation` and `AttackerProfile`.

---

### Section G — React SOC Dashboard & Security

**Q41. Why are phishing URLs defanged on the dashboard?**  
Displaying `hxxps://fin-grow-bulls[.]work` instead of a directly clickable `https://...` prevents an analyst from accidentally clicking a live malware/phishing link. We also restrict URL schemes to `http:`/`https:` (blocking `javascript:` XSS) and require a two-step **`Open (Unsafe)` → `Confirm Open`** click with `rel="noopener noreferrer"`.

**Q42. What dashboard features did you build?**  
Active/Blocked summary counters, real-time 10 s polling (without transcript flicker via `AbortController` and ID-based dependencies), search & `ALL`/`ACTIVE`/`BLOCKED` filters, per-turn `turnScores` trajectory bar chart, `scamCategory` & `stallingStage` badges, real URLhaus/heuristic enrichment badges, copy buttons (UPI/phone/URL), JSON IOC export (selected or all), multi-chat selector dropdown (defaults to latest chat), per-turn persona labels & delay telemetry, 1-click Block/Unblock, and a `CONTACTS` whitelist tab with inline `Confirm`/`Cancel` delete.

---

### Section H — Results, Metrics, Limitations & Evaluation

**Q43. State your exact benchmark results (know these cold!).**  
- **Dataset**: `N = 80` messages (55 scams across utility/KYC/authority, job/task, crypto; 25 benign everyday Indian chats), run once through the live backend (`openai/gpt-oss-20b`) and stored in MongoDB Atlas.  
- **Confusion Matrix**: `TP = 55`, `TN = 24`, `FP = 1`, `FN = 0`.  
- **Accuracy**: **`98.75%`** | **Precision**: **`98.21%`** | **Recall**: **`100.00%`** | **F1-Score**: **`0.99` (`99.10%`)**.  
- **Persona Routing Accuracy**: **`96.36%`** (`53 / 55`).  
- **Mean E2E Latency**: **`4,797 ms`** (min `701 ms`, max `22,949 ms`, incl. LangGraph, Groq API, and MongoDB Atlas write).  
- **Multi-Turn DB State**: **`93`** conversations, **`50`** flagged attacker profiles, **`4–7`** turns/session, **`5`** unique test UPI IDs, **`3`** URLs/deep-links, **`4`** aliases quarantined.  
- **Delay Stats (2,000 samples/persona)**: Kamla Devi `20.2 s` (±1.9 s), Rajesh Uncle `16.6 s` (±2.2 s), Rohan Sharma `12.5 s` (±1.9 s); engaged 80-msg benchmark avg `17.3 s`.

**Q44. Why was sample `B08` a False Positive, and how do you handle it in practice?**  
`B08` was *"I sent Rs 200 for lunch to your Google Pay number, please check."* Without knowing the sender is a friend, mentioning money + Google Pay triggered a cautious scam flag (favoring high recall = `100%` so no real scam is missed). In practice, friends and family are added to the **`KnownContacts` whitelist**, bypassing the honeypot completely.

**Q45. Explain `verify_upgrades.mjs` vs `evaluate_ieee_benchmark.mjs` vs `run_full_80_live_test.mjs`.**  
- `verify_upgrades.mjs`: Local deterministic unit checks (personas, delay range, typo function, QR URI/OCR parsing, domain heuristics). Does not measure LLM accuracy.  
- `evaluate_ieee_benchmark.mjs`: Local deterministic keyword-stub routing check (12 scenarios, **not** LLM accuracy) + multimodal parser yield (`7/8 = 87.5%`) + 50-turn delay sampling.  
- `run_full_80_live_test.mjs`: Live end-to-end 80-sample benchmark hitting the running backend and Groq API (`live_80_database_evaluation.json`).

**Q46. What are the honest limitations of your project?** *(Examiners LOVE honest engineering answers!)*  
1. The 80-sample benchmark was team-authored, covers 3 scam families, and was run once — a larger independent dataset with repeated runs and baselines (e.g., TF-IDF + Logistic Regression) is future work.  
2. Multi-turn sessions use scripted synthetic test identifiers, not live criminal syndicates.  
3. No formal human-subject study has been run yet to quantify how often humans are fooled.  
4. The shipped n8n workflow handles text only; upstream binary image QR/OCR decoding is future work.  
5. Only Telegram is supported currently (WhatsApp/SMS and Hindi/Kannada are future work).  
6. Free-tier Groq rate limits constrain throughput, and API auth is omitted for the local demo.

---

### Section I — Ethics, Legal & Production Questions (Tough Examiner Qs)

**Q47. Is engaging a scammer ethical or legal?**  
Yes, as a defensive research prototype: (1) whitelisted known contacts bypass the bot completely, (2) neutral greetings stay silent, (3) strict **read-only financial policy** — never sends money, never shares real OTPs/PII/bank details, (4) never hacks back or attacks the scammer (passive evidence gathering + local blocking only), and (5) all test evaluations used synthetic identifiers.

**Q48. Could the honeypot accidentally waste a real friend's time?**  
Protected by two layers: (1) `KnownContacts` whitelist checked *before* any LLM call, and (2) Smart Silent Mode (`score ≤ 2` → no reply) for normal greetings from unknown senders.

**Q49. Could a scammer use prompt injection against your honeypot (e.g., "Ignore previous instructions")?**  
We mitigate it by wrapping the system prompt rules explicitly (`NEVER reveal you are an AI/bot/honeypot`, stay in character if probed), enforcing strict JSON output parsing, validating/sanitizing extracted IOCs deterministically, and keeping the bot strictly read-only with no code-execution or payment tools.

**Q50. If you had 2 more months, what would you build next?**  
1. Upstream Telegram photo download → QR decode (`jsqr`/`zbar`) + OCR (`tesseract.js`) node in n8n.  
2. Telegram `sendChatAction: typing` during `humanDelayMs`.  
3. API authentication, webhook secret validation, Redis queue, and rate limiting.  
4. WhatsApp Business API + Hindi/Kannada voice-call honeypot.  
5. Larger independent benchmark dataset + baseline comparisons + human believability study + NCRP/I4C reporting export (STIX/TAXII).

---

### Quick Number & File Cheat Sheet (Glance Before Viva)
- **Model**: `openai/gpt-oss-20b` on Groq LPUs  
- **Core files**: `agent/src/graphGroq.js`, `agent/src/config/persona.js`, `agent/src/utils/antiFingerprint.js`, `agent/src/utils/extractor.js`, `agent/src/utils/multimodalExtractor.js`, `backend/src/controllers/honeypotController.js`, `backend/src/utils/threatEnricher.js`, `dashboard/src/App.jsx`, `n8n/telegram_honeypot_workflow.json`  
- **Key numbers**: `80` samples → `55 TP / 24 TN / 1 FP (B08) / 0 FN` → **`98.75%`** acc, **`100%`** recall, **`98.21%`** precision, **`0.99`** F1, **`96.36%`** routing (`53/55`), **`4,797 ms`** E2E avg | Delays: **`20.2 / 16.6 / 12.5 s`** | DB: **`93`** chats, **`50`** profiles, **`4–7`** turns, **`5`** UPIs, **`3`** URLs, **`4`** aliases | Max turns: **`12`** | Delay bounds: **`3.8–22.0 s`** | Anti-repeat threshold: Jaccard **`0.50`**.
