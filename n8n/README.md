# n8n Telegram Webhook & Routing Workflows

This directory contains workflow configurations and documentation for integrating the Honeypot backend with Telegram via **n8n**.

---

## Workflow Overview

1. **Telegram Trigger Node**:
   - Listens for incoming messages sent to the Honeypot Telegram Bot (`@bot_username`).
   - Extracts payload parameters: `chatId`, `senderId`, `senderName`, `text`, `receivedAt`.

2. **HTTP Request Node (`Ingest Message (Express API)`)**:
   - Dispatches a `POST` request to `http://host.docker.internal:3000/api/honeypot/incoming`.
   - Builds the JSON payload using `JSON.stringify({...})` so quotes, newlines, and backslashes in attacker messages never break JSON.
   - Forwards optional `qrPayload` and `textOCR` fields if an upstream image QR/OCR node populates them.

3. **Routing & Safety Guards**:
   - **`Is Known Contact?`**: Only forwards to `Route to Operator Chat` when `isKnownContact === true` (commands `/start` and `/reset` return `isCommand: true, isKnownContact: false` and are dropped silently).
   - **`Should Send Reply?`**: Checks `Boolean($json.reply) && !$json.isBlocked && !$json.isCommand` so neutral greetings (Smart Silent Mode) and blocked scammers never trigger empty Telegram sends.
   - **`Wait (Human Typing Delay)`**: Delays by `humanDelayMs` (capped at 22s). Keep `ENABLE_LIVE_DELAY=false` in `backend/.env` when using this node.
   - **`Is Dialog Active?`**: Routes active turns to `Send Honeypot Persona Reply` and final turns (`endConversation === true`) to `Send Disengagement Goodbye`.

*(Before activating `telegram_honeypot_workflow.json`, replace `YOUR_OPERATOR_TELEGRAM_CHAT_ID` and attach your Telegram Bot credentials.)*
