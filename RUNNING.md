# Running Guide — Agentic AI Honeypot

Step-by-step guide to run and test the full stack locally with **Docker n8n**, **ngrok**, **Express Backend**, **MongoDB Atlas**, and the **React SOC Dashboard**.

---

## Architecture / Ports Overview

| Service | Address | Notes |
| :--- | :--- | :--- |
| **Express Backend** | `http://localhost:3000` | API + LangGraph Groq agent + threat extraction |
| **React SOC Dashboard** | `http://localhost:5173` | Proxies `/api/*` → `http://localhost:3000` |
| **n8n (Docker)** | `http://localhost:5678` | Receives Telegram webhooks, calls `host.docker.internal:3000` |
| **ngrok Public Tunnel** | `https://flatten-bounding-overpay.ngrok-free.dev` | Exposes local n8n port `5678` to Telegram |

---

## 1. Check `backend/.env`

Make sure `backend/.env` exists (based on [backend/.env.example](backend/.env.example)) with valid values:

```env
PORT=3000
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>/honeypot
GROQ_API_KEY=gsk_...
GROQ_MAIN_MODEL=openai/gpt-oss-20b
GROQ_EXTRACT_MODEL=openai/gpt-oss-20b

# Keep false when n8n's Wait node handles typing delays (avoids double delay!)
ENABLE_LIVE_DELAY=false

# Optional: Abuse.ch URLhaus API Auth-Key if required by your account
URLHAUS_AUTH_KEY=
```

---

## 2. Start All Services

### A. Start the Backend (Terminal 1)
```powershell
cd backend
npm run dev
```
Verify it's up and connected to MongoDB:
- Open `http://localhost:3000/health`
- Expect: `"status": "UP"` and `"database": "CONNECTED"`.

### B. Start the React SOC Dashboard (Terminal 2)
```powershell
cd dashboard
npm run dev
```
- Open `http://localhost:5173`

### C. Start ngrok Tunnel (Terminal 3)
```powershell
ngrok http 5678 --url https://flatten-bounding-overpay.ngrok-free.dev
```
Keep this terminal open while testing Telegram.

### D. Make Sure n8n (Docker) Uses Your ngrok `WEBHOOK_URL`
Telegram needs n8n to register webhooks with your public ngrok URL—not `localhost`.

If your n8n container was started **without** `WEBHOOK_URL`, recreate it with your existing data volume preserved (adjust volume name if yours differs):

```powershell
# Check existing container name & mounted volume first
docker ps -a
docker inspect <your-n8n-container-name> --format "{{json .Mounts}}"
```

Example run command with `WEBHOOK_URL` set:
```powershell
docker run -it --rm `
  --name n8n `
  -p 5678:5678 `
  -e WEBHOOK_URL="https://flatten-bounding-overpay.ngrok-free.dev/" `
  -e N8N_HOST="flatten-bounding-overpay.ngrok-free.dev" `
  -e N8N_PROTOCOL="https" `
  -v n8n_data:/home/node/.n8n `
  docker.n8n.io/n8nio/n8n
```

---

## 3. Import & Configure the n8n Workflow

1. Open `http://localhost:5678`.
2. Go to **Workflows → Import from File** and select:
   - [n8n/telegram_honeypot_workflow.json](n8n/telegram_honeypot_workflow.json)
3. Attach your **Telegram Bot API Credentials** (from `@BotFather`) to all 4 Telegram nodes:
   - `Telegram Trigger`
   - `Route to Operator Chat`
   - `Send Honeypot Persona Reply`
   - `Send Disengagement Goodbye`
4. Open **`Route to Operator Chat`**:
   - Replace `YOUR_OPERATOR_TELEGRAM_CHAT_ID` with your own Telegram numeric chat ID (you can get it by messaging `@userinfobot` on Telegram).
5. Open **`Ingest Message (Express API)`** and confirm:
   - URL is `http://host.docker.internal:3000/api/honeypot/incoming`
   - Body uses `JSON.stringify(...)` (already set in the updated workflow).
6. Check **`Wait (Human Typing Delay)`**:
   - Uses `humanDelayMs / 1000` seconds (3.8 s – 22.0 s, scaled by message length).
   - Keep `ENABLE_LIVE_DELAY=false` in `backend/.env` so you don't delay twice.
   - *(Tip: For instant replies during quick prompt debugging, temporarily disable the Wait node in n8n.)*
7. Click **Save**, then toggle the workflow **Active**.

---

## 4. Test & Demo Walkthrough

### Quick Local Tests (No Telegram Needed)
From the project root:
```powershell
# 1. Deterministic module checks (personas, delays, typos, QR/OCR parser, domain heuristics)
node scripts/verify_upgrades.mjs

# 2. Local unit benchmark (keyword stub — not LLM accuracy)
node scripts/evaluate_ieee_benchmark.mjs

# 3. Simulated multi-turn scam chats against running backend:3000
node scripts/simulate_real_chat.mjs electricity_scam
node scripts/simulate_real_chat.mjs task_job_scam
node scripts/simulate_real_chat.mjs qr_code_scam
```

### Live Telegram Test Checklist
1. **Silent Mode test**: Send `"Hi"` or `"Hello"` to your bot → expect **no reply** (check backend logs: `Silent Mode - No reply sent`).
2. **Utility/KYC scam test** (*Kamla Devi*):
   - Send: `"URGENT: Your electricity will be cut tonight at 9 PM. Pay Rs 3450 to powerdiscom.bill@sbi"`
   - Expect: Pure English anxious reply with natural typo, delayed response, `activePersona: KAMLA_DEVI`.
3. **Job/task scam test** (*Rohan Sharma*):
   - First send `/reset` to clear your session (resets cleanly without sending `/reset` to operator chat).
   - Send: `"Part time YouTube liking job! Earn Rs 3000 daily. Message @HrPriyaOnline"`
   - Expect: Pure English Indian college slang (`bro`, `fr?`, `rn`, `pls`), shorter delay than Kamla Devi.
4. **Crypto scam test** (*Rajesh Gupta*):
   - Send `/reset`, then: `"Guaranteed 40% weekly returns in crypto arbitrage. Deposit at https://fin-grow-bulls.work"`
   - Expect: Cautious businessman English, URLhaus/domain heuristic enrichment badge in Dashboard.
5. **Backup IOC elicitation**:
   - Keep replying as the scammer for 3–5 turns → Stage 2 (app/link friction) → Stage 3 (payment failed, asks for backup UPI/bank + IFSC).
6. **Proper closing & auto-block**:
   - Continue to turn 12 (or trigger early natural exit after turn 6 if repeating) → context-aware English goodbye + auto-block enabled on `AttackerProfile`.
   - Send one more message → silently dropped & `blockedAttemptsCount` increments on the Dashboard.
7. **Dashboard checks** (`http://localhost:5173`):
   - Confirm threat card, `turnScores` trajectory bars, defanged URLs + real enrichment badge, Copy buttons, Export IOCs JSON, chat switcher, search/filters, Block/Unblock button, and `CONTACTS` whitelist tab (adding your sender ID auto-unblocks it).

---

## 5. Resetting Your Test Account

- **Reset active chat session**: Send `/reset` in Telegram.
- **If auto-blocked after a full 12-turn run**: Open `http://localhost:5173` → select your test profile → click **Unblock Sender** (or whitelist your ID in the **CONTACTS** tab to test operator pass-through).

---

## 6. Troubleshooting

| Symptom | Fix |
| :--- | :--- |
| n8n fails to connect to `host.docker.internal:3000` | Make sure backend is running on port `3000` and Windows Firewall allows Node.js on local networks. Test inside Docker with `docker exec <n8n> wget -qO- http://host.docker.internal:3000/health`. |
| Telegram sends messages, n8n never triggers | Confirm ngrok is running on `5678` with `--url https://flatten-bounding-overpay.ngrok-free.dev`, `WEBHOOK_URL` is set in n8n container, and workflow is toggled **Active**. |
| Double delay (e.g., 30–40 s) | Ensure `ENABLE_LIVE_DELAY=false` in `backend/.env` when using n8n's `Wait` node. |
| Groq `429 Rate Limit` warnings | Normal on free tier during rapid bursts; built-in exponential backoff retries automatically. Wait a few seconds between turns. |
| Dashboard shows old profiles missing | Refresh page; alerts API now returns up to `limit=200` by default. |
| `node_modules` issues after pulling | Run `npm install` in `agent/`, `backend/`, and `dashboard/`. |

---

## 7. Next Optional Upgrades (After Live Testing)

1. Add a Telegram **`sendChatAction: typing`** node before `Wait (Human Typing Delay)` in n8n so the bot shows *"typing..."* while waiting.
2. Add **live DB telemetry inspection** via `node scripts/collect_live_metrics.mjs` to review real responses and tune `temperature` or typo rates in `agent/src/graphGroq.js` & `agent/src/utils/antiFingerprint.js`.
3. Optionally display `delayBreakdown` (`readingMs`, `thinkingMs`, `typingMs`, `jitterMs`) and `endReason` right in the React Dashboard transcript panel for demo visibility.
4. Optionally enable **double-message bursts** (splitting short replies like `"wait one sec"` → 3 s → `"app is stuck loading"`).
