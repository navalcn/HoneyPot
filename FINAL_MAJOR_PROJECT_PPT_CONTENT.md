# FINAL MAJOR PROJECT PRESENTATION: SLIDE-BY-SLIDE CONTENT

Use this content directly inside your presentation template: **`Major FINAL temp.pptx`**.

---

### SLIDE 1: Title Slide
* **Project Title**: **Deceive to Defend: An Autonomous Agentic AI Honeypot for Proactive Scam Intelligence and Threat Extraction**
* **Department**: Department of Artificial Intelligence and Data Science
* **Institution**: Global Academy of Technology, Bengaluru, Karnataka
* **Project Batch / Team Members**:
  - **Naval C. N.** (1GA23AD034)
  - **Chaitanya A. M.** (1GA23AD011)
  - **Emmanuel Lara** (1GA23AD015)
* **Under the Guidance of**: **Dr. Ugranada Channabasava**, Associate Professor / Professor, Dept. of AI & DS, GAT

---

### SLIDE 2: Problem Statement *(Single Paragraph Format - As Requested)*
> Rapid digitization of Indian payment ecosystems like UPI has spurred an unprecedented surge in conversational cyber fraud across Telegram and WhatsApp, where scammers exploit panic and lucrative fake jobs to siphon money. Existing defenses operate purely passively by filtering or discarding suspicious messages, which protects a single user momentarily but imposes zero cost on the scammer while abandoning critical forensic intelligence such as destination UPI IDs, mule accounts, and phishing links. There is an urgent need for an active, autonomous deceptive defense system that can engage scammers in real time, waste their operational resources, extract actionable cyber threat intelligence, and automatically enforce perimeter blocking without requiring costly computing infrastructure or human intervention.

---

### SLIDE 3: Motivation & Research Gap
* **Asymmetric Cyber Economics**: Attackers automate mass scam blasts at near-zero marginal cost, while victims and cyber defense cells react only after irreversible financial loss.
* **Limitations of Existing Chatbots**:
  - High inference latency (>2–4s) and unsustainable token costs when using proprietary APIs like GPT-4.
  - Predictable, grammatically flawless responses that scammers easily flag as AI bots.
  - Inability to ingest multi-modal artifacts such as dynamic UPI payment QR codes.
* **Our Solution**: An autonomous honeypot running low-latency Groq LPU inference with culturally authentic personas, stochastic anti-fingerprinting delays, and NPCI-compliant QR code decoding at zero marginal API cost.

---

### SLIDE 4: Project Objectives
1. **Autonomous Scam Classification**: Automatically detect incoming social engineering vectors (KYC freeze, utility bill threats, job/task scams, crypto fraud) in real time.
2. **Adaptive Persona Stalling**: Implement a multi-turn state machine dynamically switching between cultural victim personas (*Kamla Devi*, *Rohan Sharma*, *Rajesh Uncle*) to sustain engagement.
3. **Anti-Fingerprinting Evasion**: Deploy a dual-stage Gaussian delay model (cognitive reading + keystroke speed) and phonetic typo injection to defeat attacker bot-detection heuristics.
4. **Multi-Modal IOC Extraction**: Autonomously decode UPI QR deep links (`upi://pay`), parse image OCR text, and cross-reference links with URLhaus abuse threat feeds.
5. **Real-Time SOC Console & Automated Firewall**: Provide visual telemetry for security analysts and enforce instant blacklisting on confirmed scammers.

---

### SLIDE 5: Overall System Architecture
*(Display the 5-Tier Architecture Flowchart from Section III)*
* **Tier 1: Ingestion & Safety Firewall**: Webhook ingestion via n8n from Telegram; Known-contact whitelist check; Automated block enforcement for known scammers; Per-chat concurrency serializer.
* **Tier 2: LangGraph Agent Engine**: Groq LPU inference (`openai/gpt-oss-20b`, 4,797 ms mean E2E latency incl. DB writes); 0–10 scam scoring; Smart Silent Mode (score $\le 2$ remains silent for neutral greetings).
* **Tier 3: Anti-Fingerprinting Engine**: Dynamic response latency timer $T_{\text{delay}} = T_{\text{think}} + T_{\text{type}} + \text{Jitter}$; Hinglish mobile typo generator.
* **Tier 4: Forensic Threat Harvester**: NPCI QR code URI parser; 2-Tier Indian UPI regex engine; URLhaus reputation and domain heuristic scorer.
* **Tier 5: Persistence & SOC Dashboard**: MongoDB Atlas database storing transcripts and IOC profiles; React SOC console with 1-click firewall controls.

---

### SLIDE 6: Dynamic Multi-Persona State Machine
* **Kamla Devi (65yo Retired Schoolteacher, Jaipur)**:
  - *Triggered On*: Electricity power cut threats, bank card suspension, KYC verification panic.
  - *Texting Style*: Broken Hinglish fragments (*"hai ram"*, *"arre beta"*), panicked compliance, slow mobile typing.
* **Rohan Sharma (21yo Broke Engineering Student, Delhi)**:
  - *Triggered On*: Work-from-home gigs, YouTube video like/rating tasks, quick money scams.
  - *Texting Style*: Fast college slang (*"bro"*, *"bhai"*, *"kitna milega?"*, *"done bhai"*), eager for pocket money.
* **Rajesh Uncle (52yo Textile Merchant, Surat)**:
  - *Triggered On*: High-yield crypto trading, forex arbitrage, insider stock tips.
  - *Texting Style*: Respectful Indian merchant tone (*"Namaste ji"*, *"sure profit hoga na?"*), cautious greed.
* **5-Stage Stalling Playbook**:
  1. *Hook & Panic* $\rightarrow$ 2. *Feign App/UI Errors* $\rightarrow$ 3. *Staged Payment Failure (forces backup accounts)* $\rightarrow$ 4. *PIN/OTP Confusion* $\rightarrow$ 5. *Controlled Disengagement*.

---

### SLIDE 7: Anti-Fingerprinting Latency & Typo Model
* **The Evasion Formula**:
  $$T_{\text{delay}} = T_{\text{think}}(L_{\text{in}}) + (L_{\text{out}} \cdot k_{\text{type}}) + W \cdot \tau_{\text{pause}} + \epsilon$$
* **Stage 1 (Cognitive Deliberation)**: Simulates reading comprehension based on inbound threat length ($L_{\text{in}}$) plus persona hesitation ($\tau_{\text{verify}} \approx 4.5\text{s}$ for Kamla Devi searching for glasses).
* **Stage 2 (Physical Typing Speed)**: Strictly proportional to reply character length ($L_{\text{out}}$) at $140\text{ ms/char}$ for Kamla Devi and $60\text{ ms/char}$ for Rohan Sharma, plus inter-word pauses ($180\text{ ms/word}$).
* **Stage 3 (Hesitation Jitter)**: Random pauses simulating app switching (opening PhonePe / checking SMS).
* **Typo Perturbation**: Injects natural smartphone errors (*pls*, *paymnt*, *accont*, *msg*) with probability $P = 0.22$.

---

### SLIDE 8: Multi-Modal Threat Extraction & Enrichment
* **NPCI Dynamic QR URI Parsing**:
  - Scammers send QR images instead of text to bypass spam filters.
  - The backend parser unpacks pre-decoded UPI deep-link payloads: `upi://pay?pa=scammer@bank&pn=Fraudster&am=5000&mc=0000` (upstream image decoding/OCR feeds the payload).
  - Automatically parses Virtual Payment Address (VPA), payee merchant name, and requested amount.
* **Threat Enrichment Pipeline**:
  - Ingests URLs and queries the open **URLhaus (Abuse.ch)** API.
  - Inspects suspicious Top-Level Domains (`.top`, `.xyz`, `.buzz`) and sub-domain entropy.

---

### SLIDE 9: Experimental Results & Benchmarking
* **Controlled 80-Sample Benchmark (Aligned with Submitted Report)**:
  - **Scam Detection Accuracy**: **98.75%** (TP: 55, TN: 24, FP: 1 [B08], FN: 0)
  - **Precision / Recall / F1**: **98.21% / 100.00% / 0.99 (99.10%)**
  - **Persona Routing Accuracy**: **96.36% (53/55)**
  - **Mean End-to-End Latency**: **4,797 ms** (min 701 ms, max 22,949 ms, incl. DB writes)
* **Response-Delay Distribution (2,000 Samples per Persona)**:
  - **Rohan Sharma**: mean **12.5 s** ($\sigma = 1.9\text{ s}$)
  - **Rajesh Uncle**: mean **16.6 s** ($\sigma = 2.2\text{ s}$)
  - **Kamla Devi**: mean **20.2 s** ($\sigma = 1.9\text{ s}$, max 22.0 s)
* **Operating Cost**:
  - **Marginal API Cost**: **Rs. 0.000** (Free-tier open-weights execution on Groq LPUs)

---

### SLIDE 10: Multi-Turn Adversary Sessions & MongoDB Atlas Telemetry
* **Database & Session Telemetry (Synthetic Test Sessions)**:
  - Total Recorded Conversations in DB: **93 Conversations**
  - Flagged Attacker Profiles in DB: **50 Profiles**
  - Multi-Turn Session Depth: **4 – 7 turns / session**
  - Mean Engaged Benchmark Delay: **17.3 s** (56 engaged samples)
* **Harvested Test Indicators of Compromise (IOCs)**:
  - **5 Unique Test UPI IDs**: `powerdiscom.bill@sbi`, `electricity.emergency@hdfcbank`, `viptasks.reward@icici`, `cryptotrading88@icici`, `kyc.verification.desk@axisbank`
  - **3 Phishing URLs & Deep-Links**: `https://youtube-brand-booster.biz/client9`, `https://cryptotrading-vip.work`, `upi://pay?pa=kyc.verification.desk@axisbank`
  - **4 Attacker Aliases**: Officer Sharma, HR Ananya, Crypto Master, Bank KYC Desk
  - **Firewall Enforcement**: Confirmed scammer sender IDs permanently blocked in database.

---

### SLIDE 11: Scripted Conversation Case Studies (Test Data)
* **Case Study 1 (Electricity Disconnection Scam — 7 Turns, Kamla Devi)**:
  - Scripted scammer threatened power cut at 9:30 PM for Rs 3,450.
  - Kamla Devi persona feigned a PhonePe error on `powerdiscom.bill@sbi`.
  - Scammer disclosed backup UPI: `electricity.emergency@hdfcbank`.
* **Case Study 2 (YouTube Task Scam — 6 Turns, Rohan Sharma)**:
  - Scripted recruiter offered Rs 2,500–5,000/day for video likes and Google Maps reviews.
  - Extracted phishing portal `https://youtube-brand-booster.biz/client9` and deposit UPI `viptasks.reward@icici`.
* **QR / OCR Scope Note**:
  - Module parses pre-decoded `upi://pay` URIs and OCR text; upstream image decoding is listed under Future Work.

---

### SLIDE 12: SOC Analyst Console & Live Demo
*(Include screenshot or live demonstration of the React SOC Console at `http://localhost:5173`)*
* **Key Features Displayed**:
  - Real-time Threat Card Feed with confidence ratings.
  - Live IOC Viewer (UPI tags, Bank Accounts, Domains, Phone numbers).
  - Multi-Turn Transcript Inspector showing persona badges (*Kamla Devi*, *Rohan Sharma*) and simulated typing delays.
  - 1-Click Interactive Firewall Control (Instant Block / Unblock).

---

### SLIDE 13: Conclusion & Future Scope
* **Conclusion**:
  - Successfully designed, implemented, and validated an autonomous agentic honeypot.
  - Shifted cyber fraud economics from passive victim loss to active adversary resource exhaustion.
  - Extracted test IOCs cleanly as structured JSON with zero marginal API cost using Groq LPUs.
* **Future Work**:
  - Integration with Voice AI for automated telephony / IVR scam call defense.
  - Reinforcement Learning (RL) to dynamically maximize attacker stalling duration.
  - Automated reporting integration with the Indian National Cyber Crime Reporting Portal (NCRP / I4C).
