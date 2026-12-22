# Threat Intelligence Extraction Schema

This document defines the normalized JSON record extracted when a conversation is flagged as a scam. Extraction combines **Groq LPU (`openai/gpt-oss-20b`)** JSON-mode extraction (`agent/src/utils/extractor.js`) with a deterministic 2-tier regex & `upi://pay` parser layer, followed by URLhaus + domain-heuristic enrichment (`backend/src/utils/threatEnricher.js`).

## Normalized Threat Intelligence Schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "ThreatIntelligenceRecord",
  "type": "object",
  "properties": {
    "financialDetails": {
      "type": "object",
      "properties": {
        "upiIds": {
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "id": { "type": "string" },
              "confidence": { "type": "string", "enum": ["high", "low"] }
            },
            "required": ["id", "confidence"]
          },
          "description": "Two-tier confidence-labelled UPI Virtual Payment Addresses (e.g. powerdiscom.bill@sbi)."
        },
        "bankAccounts": {
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "accountNumber": { "type": "string" },
              "ifsc": { "type": "string" },
              "bankName": { "type": "string" }
            },
            "required": ["accountNumber"]
          }
        },
        "cards": {
          "type": "array",
          "items": { "type": "string" }
        }
      },
      "required": ["upiIds", "bankAccounts", "cards"]
    },
    "links": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "url": { "type": "string" },
          "domain": { "type": "string" },
          "description": { "type": "string" }
        },
        "required": ["url", "domain"]
      }
    },
    "attackerIdentifiers": {
      "type": "object",
      "properties": {
        "phoneNumbers": { "type": "array", "items": { "type": "string" } },
        "aliases": { "type": "array", "items": { "type": "string" } },
        "handles": { "type": "array", "items": { "type": "string" } }
      },
      "required": ["phoneNumbers", "aliases", "handles"]
    }
  },
  "required": ["financialDetails", "links", "attackerIdentifiers"]
}
```

## Session & Enrichment Fields (`Conversation` & `AttackerProfile`)

| Field | Location | Description |
| :--- | :--- | :--- |
| `activePersona` | `Conversation`, `AttackerProfile`, `turn` | `KAMLA_DEVI`, `ROHAN_SHARMA`, or `RAJESH_UNCLE` |
| `scamCategory` | `Conversation`, `AttackerProfile` | Classified scam vector (e.g. `electricity_bill`, `job_offer`, `crypto_investment`, `benign`) |
| `stallingStage` | `Conversation` | Explicit 1–5 stalling stage progression |
| `simulatedHumanDelayMs` | `Conversation`, `turn` | Gaussian anti-fingerprinting typing delay (`3800`–`22000` ms) |
| `turnScores` | `Conversation` | Array of `{ turnNumber, score, reasoning, timestamp }` |
| `threatEnrichment` | `Conversation`, `AttackerProfile` | `{ urlReputations: [{ url, domain, urlhaus, heuristics, isHighRisk, checkedAt }] }` |
| `isBlocked`, `blockedAttemptsCount` | `AttackerProfile` | Automated firewall enforcement state and atomic drop counter |

## Extraction & Normalization Logic

1. **Parallel LLM Extraction**: Groq (`GROQ_EXTRACT_MODEL`, default `openai/gpt-oss-20b`) extracts financial details, phishing links, and attacker identifiers in parallel with a 10 s timeout and 429 retry backoff.
2. **Deterministic Regex & Deep-Link Layer**:
   - **UPI IDs (2-Tier)**: High-confidence known Indian PSP/bank handles (`@okaxis`, `@oksbi`, `@okhdfcbank`, `@okicici`, `@sbi`, `@axisbank`, `@ybl`, `@paytm`, `@upi`, `@axl`, `@ibl`, `@apl`, `@hdfcbank`, `@icici`, `@kotak`, etc.) plus `upi://pay?pa=...` deep links; low-confidence fallback filters out standard email domains.
   - **URLs**: `https?://` links strictly (trailing punctuation stripped); UPI IDs are not placed in `links`.
   - **Telegram Handles**: Standalone `@handle` tokens only (excludes UPI/email domains).
   - **Indian Phone Numbers**: Digit-boundary regex normalized to `+91XXXXXXXXXX` (supports optional dash/space separators, does not slice bank accounts/cards).
3. **Multi-Modal Text/URI Parser**: `extractMultiModalThreats()` parses pre-decoded `qrPayload` (`upi://pay` or `https?://`) and `textOCR` strings. Raw image-buffer decoding and OCR happen upstream.
4. **Enrichment**: `enrichThreatIntelligence()` inspects both `links` and legacy `phishingUrls`, querying URLhaus (5 s timeout, optional `URLHAUS_AUTH_KEY`) and local domain heuristics (suspicious TLDs, deep subdomains, valid IPv4 hosts).
