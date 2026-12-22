# React SOC Analyst Threat Intelligence Dashboard

A modern, dark-mode cybersecurity Operations Console (SOC) built with **React** and **Vite** for monitoring active honeypot operations, analyzing extracted forensic metadata, and managing automated firewall blocking.

---

## Features

- **Real-Time Alert Feed**: Polls `/api/honeypot/alerts?limit=200` every 10 seconds with search, status filters (`All`/`Active`/`Blocked`), summary counters, manual Refresh, and JSON IOC export.
- **Forensic Threat Intelligence Panels**:
  - **Per-Turn Scam Score Trajectory**: Visual turn-by-turn score bar chart (`turnScores`) with reasoning tooltips.
  - **Flagged Financial Targets**: High/low confidence verified Indian UPI tags (with Copy button), bank account numbers, IFSC codes, and credit cards.
  - **Malicious Domains & Real Enrichment**: Defanged URLs (`hxxps://`, `[.]`) with real URLhaus/domain-heuristic status badges and explicit confirmation before opening any live link.
  - **Attacker Identifiers**: Phone numbers, Telegram handles, and aliases/personas.
- **Live Multi-Turn Transcript Viewer**: Chat switcher for repeat scammers, per-turn persona badges (*Kamla Devi*, *Rohan Sharma*, *Rajesh Uncle*), and simulated typing delay telemetry (no polling flicker).
- **Firewall & Whitelist Controls**:
  - 1-Click `Enforce Immediate Block` / `Unblock Sender` with loading/error states.
  - `CONTACTS` tab to manage whitelisted `KnownContact` IDs with inline delete confirmation (whitelisting auto-unblocks previously blocked IDs).

---

## Running Locally

```bash
# Navigate to dashboard directory
cd dashboard

# Install dependencies
npm install

# Start Vite development server
npm run dev
```

*The dashboard will be available at `http://localhost:5173`.*

---

## Configuration (`vite.config.js`)

Vite is configured with an automated HTTP proxy to route `/api/*` calls directly to the Express backend running on `http://localhost:3000`.
