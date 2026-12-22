# Honeypot System Documentation

This directory contains technical schemas and architectural references for the Autonomous Honeypot system.

---

## Contents

- **[`schema.md`](file:///c:/Users/Naval/Downloads/Honeypot/docs/schema.md)**: Database schemas and data models for:
  - `Conversation` (turns with per-turn persona/delay, `stallingStage`, `turnScores`, confidence, `threatIntelligence`, `threatEnrichment`).
  - `AttackerProfile` (sender identifiers, 2-tier UPI IDs, bank accounts, URLs, `threatEnrichment`, `activePersona`, `scamCategory`, block status).
  - `KnownContact` (whitelisted contacts).
- **[`BENCHMARK_EVALUATION_REPORT.md`](file:///c:/Users/Naval/Downloads/Honeypot/docs/BENCHMARK_EVALUATION_REPORT.md)**: Itemized 80-sample benchmark summary aligned with the submitted report (`Honeypot_Report_Final.pdf`).
- **[`UPDATED_REPORT_CHAPTER_8.md`](file:///c:/Users/Naval/Downloads/Honeypot/docs/UPDATED_REPORT_CHAPTER_8.md)**: Reference Chapter 8 draft matching the submitted report.
- **Core Architecture & Threat Extractor**:
  - 2-Tier Indian UPI regex engine + `upi://pay` QR URI/OCR text parser.
  - Groq LPU inference (`openai/gpt-oss-20b`).
  - URLhaus + domain-heuristic enrichment (`threatEnricher.js`).
  - Automated Honeypot Firewall & Block policies.
