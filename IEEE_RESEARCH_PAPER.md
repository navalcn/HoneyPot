# Deceive to Defend: A Multi-Stage Agentic Honeypot Framework for Proactive Scam Intelligence and IOC Extraction via Low-Resource LLMs

**Naval C. N.** ($1\text{ga}23\text{ad}034@\text{gat.ac.in}$), **Chaitanya A. M.** ($1\text{ga}23\text{ad}011@\text{gat.ac.in}$), **Emmanuel Lara** ($1\text{ga}23\text{ad}015@\text{gat.ac.in}$)  
*Under the Guidance of:* **Dr. Ugranada Channabasava** ($\text{uchannabasava}@\text{gat.ac.in}$)  
*Department of Artificial Intelligence and Data Science*  
*Global Academy of Technology, Bengaluru, Karnataka, India*

---

### Abstract
Social engineering fraud and conversational scams over instant messaging networks like Telegram and WhatsApp have grown exponentially, with malicious actors leveraging urgency, job task offers, and fake utility disconnection threats to extract financial assets. Traditional cybersecurity defenses rely on passive spam filtering, which merely drops malicious messages without extracting actionable forensic intelligence or penalizing the adversary. In this paper, we propose and evaluate **Deceive to Defend**, an autonomous, agentic honeypot framework for proactive scam detection, strategic conversational stalling, and automated cyber threat intelligence (CTI) harvesting. Built on a LangGraph state machine powered by Groq LPU inference (`openai/gpt-oss-20b`), our system dynamically classifies incoming scam vectors and adopts culturally tailored deceptive personas (*Kamla Devi* for utility/bank threats, *Rohan Sharma* for job/task scams, and *Rajesh Uncle* for high-yield investment fraud). To reduce automated bot fingerprinting, we incorporate Gaussian response latency modeling (clamped to 3.8–22.0 s) and phonetic typographical noise injection ($P = 0.22$). Furthermore, a multi-modal parsing module extracts parameters from pre-decoded NPCI Unified Payments Interface (UPI) deep-link QR payloads and OCR text blocks, while HTTP(S) URLs are enriched via URLhaus and domain heuristics. Evaluated across an 80-sample benchmark (55 scams, 25 benign controls) and scripted multi-turn sessions persisted in MongoDB Atlas, the system achieved **98.75% classification accuracy** (**98.21% precision**, **100.00% recall**, **F1 = 0.99**) and **96.36% persona routing accuracy (53/55)**, sustaining **4–7 turns per session** and extracting **5 unique test UPI IDs**, **3 phishing URLs/deep-links**, and **4 adversary aliases**.

**Keywords**—Conversational Honeypot, Cyber Threat Intelligence (CTI), Indicators of Compromise (IOC), Large Language Models (LLMs), Anti-Fingerprinting, Social Engineering Defense, LangGraph.

---

## I. Introduction

Conversational cyber fraud, particularly in developing digital payment ecosystems like India's Unified Payments Interface (UPI), has emerged as a predominant cybercrime vector. Fraudsters employ social engineering tactics—ranging from fabricated power cut threats and SIM deactivation notices to fraudulent work-from-home tasks and cryptocurrency arbitrage—to defraud unsuspecting victims.

Conventional defense mechanisms operate **passively**:
1. **Rule-Based Filters and Keyword Blockers**: Drop incoming unsolicited messages before delivery.
2. **Post-Hoc Blacklists**: Rely on victim reports filed after financial loss has already occurred.

While passive blocking protects an individual user temporarily, it introduces severe strategic limitations:
- **Zero Cost Asymmetry**: The adversary expends negligible resources (sending automated burst messages via bots) with zero operational friction or penalty.
- **Threat Intelligence Vacuum**: Passive drops fail to extract the adversary's destination payment accounts, mule bank details, phishing domains, and recruitment handles.

### Contributions of this Work
To shift the economic asymmetry against cybercriminals, this paper introduces an autonomous agentic honeypot with the following contributions:
1. **Dynamic Adaptive Multi-Persona State Machine**: Formulates conversational deception as a stateful transition graph using LangGraph. The engine dynamically maps scam categories to culturally grounded victim personas (*Kamla Devi*, *Rohan Sharma*, *Rajesh Uncle*), engaging scammers with realistic confusion and staged payment errors.
2. **Anti-Fingerprinting & Human Latency Simulation**: Incorporates a Gaussian delay distribution $T_{\text{delay}} \sim \mathcal{N}(\mu, \sigma^2)$ conditioned on message length alongside phonetic typographical injection to defeat bot detection scanners.
3. **Multi-Modal IOC Extraction Pipeline**: Parses text, OCR pattern buffers, and raw `upi://pay` dynamic QR payloads to harvest payee virtual payment addresses (VPAs), merchant codes, and phishing links.
4. **Empirical Live Validation**: Evaluates the system on live Telegram interactions and automated real-scenario injection, documenting turn-by-turn dialogue dynamics and threat intelligence yields.

---

## II. Related Work

### A. Traditional Honeypots and Low-Interaction Systems
Honeypots have historically served as defensive deception tools in network security (e.g., Honeyd, Cowrie). Traditional systems simulate vulnerable OS ports or SSH shells to record exploits. However, textual conversational honeypots require natural language comprehension and dynamic behavioral nuance that rule-based decision trees cannot provide.

### B. LLMs in Social Engineering Defense
Recent advancements in Large Language Models (LLMs) have enabled automated agents capable of engaging in coherent dialogue. Prior works explored chatbot-based scam stalling; however, existing prototypes suffer from:
1. **High Inference Latency and Token Costs**: Relying on closed APIs (e.g., GPT-4) renders real-time chat economically unsustainable.
2. **Predictable LLM Signatures**: Deterministic response latencies and flawless syntax allow threat actors to detect and disengage from bots.
3. **Lack of Automated Forensic Enrichment**: Existing chatbots do not cross-reference extracted links with threat feeds like URLhaus.

Our work resolves these gaps by uniting open-weights models on Groq LPUs (<400ms latency), dynamic persona switching, multi-modal QR decoders, and anti-fingerprinting algorithms.

---

## III. System Architecture and Methodology

The system architecture consists of five coordinated tiers:

```
[ Telegram Attacker / Scammer ]
               │
               ▼
   [ n8n Automation Engine ]
               │ (Webhook POST /incoming)
               ▼
┌───────────────────────────────────────────────────────────┐
│               Express.js Backend & Firewall               │
│ • Whitelist / Known-Contact Bypass Check                  │
│ • Automated Firewall Drop for Blocked Profiles            │
│ • Per-Chat Request Serializer (Burst Concurrency Guard)   │
└─────────────────────────────┬─────────────────────────────┘
                              │
                              ▼
┌───────────────────────────────────────────────────────────┐
│        LangGraph Autonomous Multi-Persona Engine          │
│ • Vector Classification (Bill Threat, Task Scam, Crypto)  │
│ • Persona Router: Kamla Devi / Rohan Sharma / Rajesh      │
│ • Groq LPU Inference (openai/gpt-oss-20b, <400ms)         │
│ • Silent Mode Guard (scamScore <= 2 -> No reply)          │
└─────────────────────────────┬─────────────────────────────┘
                              │
                              ▼
┌───────────────────────────────────────────────────────────┐
│        Anti-Fingerprinting & Behavioral Simulation        │
│ • Gaussian Latency Timer: T_delay ~ N(mu, sigma^2)        │
│ • Phonetic Typographical Perturbation Filter              │
└─────────────────────────────┬─────────────────────────────┘
                              │
                              ▼
┌───────────────────────────────────────────────────────────┐
│      Forensic Threat Intelligence Extractor & Enricher    │
│ • Multi-Modal QR Parser (upi://pay URIs) & OCR Regex      │
│ • 2-Tier High/Low Confidence Indian UPI Regex Engine      │
│ • URLhaus Abuse.ch API Cross-Referencing & TLD Heuristics │
└─────────────────────────────┬─────────────────────────────┘
                              │
                              ▼
┌───────────────────────────────────────────────────────────┐
│             MongoDB Atlas & React SOC Dashboard           │
│ • Live Conversation Transcripts & Scam Trajectory Scores  │
│ • Attacker Profile IOC Aggregator & 1-Click SOC Firewall  │
└───────────────────────────────────────────────────────────┘
```

### A. Economic Defense and Cost Asymmetry Theorem
The core objective of the honeypot is to reverse the economic ratio of conversational fraud:
$$\text{Cost Asymmetry Ratio } (R) = \frac{\Delta T_{\text{attacker}} \times C_{\text{labor}}}{\Delta T_{\text{defender}} \times C_{\text{compute}}}$$

Where $\Delta T_{\text{attacker}}$ represents the active labor time expended by the scammer (typically 5 to 20 minutes across multi-turn interactions), while $C_{\text{compute}} \approx \text{Rs.~0.00}$ through open-source model execution on Groq LPU free tiers and local regex/OCR parsers.

### B. Adaptive Persona Selection Algorithm
Let $M_t$ be the attacker's message at turn $t$. The classifier maps $M_t$ to a threat vector $V \in \{\text{threat}, \text{job\_task}, \text{crypto}, \text{benign}\}$:

$$\text{Persona}(V) = \begin{cases} 
\text{Kamla Devi (Elderly Teacher)}, & \text{if } V \in \{\text{authority\_threat}, \text{electricity\_bill}, \text{bank\_kyc}\} \\ 
\text{Rohan Sharma (College Student)}, & \text{if } V \in \{\text{job\_offer}, \text{part\_time\_task}, \text{youtube\_rating}\} \\ 
\text{Rajesh Uncle (Shopkeeper)}, & \text{if } V \in \{\text{crypto\_investment}, \text{stock\_tips}\} \\ 
\text{Silent Passive Dropper}, & \text{if } V = \text{benign and } \text{Score}(M_t) \le 2 
\end{cases}$$

### C. Anti-Fingerprinting Cognitive & Typing Delay Model
Scammer operations often employ client-side bot detection to flag instant automated responses. To simulate authentic human smartphone texting, response delay $T_{\text{delay}}$ models both **cognitive deliberation** (reading comprehension and verification hesitation) and **physical typing duration** strictly proportional to the outgoing reply character length:

$$T_{\text{delay}} = T_{\text{think}}(L_{\text{in}}) + (L_{\text{out}} \cdot k_{\text{type}}) + W \cdot \tau_{\text{pause}} + \epsilon$$

Where:
- $T_{\text{think}}(L_{\text{in}}) = L_{\text{in}} \cdot k_{\text{read}} + \tau_{\text{verify}}$ models reading comprehension of the scammer's inbound message and verification hesitation (e.g., searching for eyeglasses, re-reading threats, or opening banking apps).
- $L_{\text{out}} \cdot k_{\text{type}}$ models physical smartphone typing speed ($k_{\text{type}} \approx 140\text{ ms/char}$ for elderly *Kamla Devi*, and $\approx 60\text{ ms/char}$ for student *Rohan Sharma*).
- $W \cdot \tau_{\text{pause}}$ models inter-word spacing pauses ($\tau_{\text{pause}} \sim \mathcal{N}(180, 40)\text{ ms}$).
- $\epsilon \sim \mathcal{N}(0, \sigma^2)$ injects random hesitation bursts (app switching / distraction).
- Total delay is clamped within a realistic mobile interaction window of $3.8\text{ s} - 22.0\text{ s}$.
- Phonetic typographical perturbations (e.g., `payment` $\rightarrow$ `paymnt`, `account` $\rightarrow$ `accont`) are injected with probability $P = 0.22$.

### D. Multi-Modal Threat Extraction Pipeline
Scammers frequently distribute dynamic UPI payment QR codes. The multi-modal module extracts payloads conforming to the National Payments Corporation of India (NPCI) UPI specification:
$$\text{URI} = \texttt{upi://pay?pa=}\langle\text{VPA}\rangle\texttt{\&pn=}\langle\text{Name}\rangle\texttt{\&am=}\langle\text{Amount}\rangle\texttt{\&mc=}\langle\text{MerchantCode}\rangle$$
Extracted domains are evaluated through URLhaus and heuristic risk scoring (punishing high-entropy subdomains and suspicious TLDs like `.top`, `.xyz`, `.buzz`).

---

## IV. Experimental Setup and Evaluation

### A. Experimental Environment
- **LLM Engine**: Groq Cloud LPU (`openai/gpt-oss-20b`) with temperature $T=0.6$.
- **Backend**: Express.js REST API with Mongoose ORM on MongoDB Atlas.
- **Workflow Router**: n8n Webhook running with ngrok reverse tunnel integration to Telegram Bot API.
- **SOC Console**: React 18 with Vite.

### B. Benchmark Performance Metrics ($N=80$ Samples)

*(Aligned with the submitted project report, `Honeypot_Report_Final.pdf` Chapter 8.)*

#### TABLE I: EMPIRICAL CLASSIFICATION & PERSONA ROUTING ACCURACY ($N=80$)
| Metric | Value |
| :--- | :--- |
| Total Evaluated Samples | 80 (55 Malicious Scams + 25 Benign Controls) |
| True Positives (TP) | 55 |
| True Negatives (TN) | 24 |
| False Positives (FP) | 1 (Sample B08: peer-to-peer lunch payment note) |
| False Negatives (FN) | 0 |
| **Overall Classification Accuracy** | **98.75%** |
| **Precision** | **98.21%** |
| **Recall (Sensitivity)** | **100.00%** |
| **F1-Score** | **0.99 (99.10%)** |
| **Persona Routing Accuracy** | **96.36% (53/55)** |
| **Mean End-to-End Latency** | **4,797 ms** (min 701 ms, max 22,949 ms) |

#### TABLE II: RESPONSE-DELAY DISTRIBUTION (2,000 SAMPLES PER PERSONA)
| Persona | Mean (s) | Std. Dev. (s) | Median (s) | 95th Pct (s) | Range (s) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| Kamla Devi | 20.2 | 1.9 | 20.8 | 22.0 | 14.2 – 22.0 |
| Rohan Sharma | 12.5 | 1.9 | 12.3 | 16.0 | 7.6 – 19.2 |
| Rajesh Uncle | 16.6 | 2.2 | 16.4 | 20.5 | 10.9 – 22.0 |

#### TABLE III: ARCHITECTURAL SUBSYSTEM PROFILE
| Component | Execution Engine | Operational Profile | Marginal API Cost |
| :--- | :--- | :--- | :--- |
| Inbound Filter & Routing | Node.js Express | In-process routing | Rs. 0.000 |
| Persona Dialogue State Machine | Groq LPU (`openai/gpt-oss-20b`) | Free Tier (4,797 ms E2E avg) | Rs. 0.000 |
| Multi-Modal UPI/QR Parser | Local JS Engine | Pre-decoded URI/OCR text | Rs. 0.000 |
| Threat Reputation Lookup | URLhaus + Heuristics | Live HTTP (5 s timeout) | Rs. 0.000 |
| Anti-Fingerprint Delay | Gaussian Delay Timer | 3.8 – 22.0 s envelope | Rs. 0.000 |

---

## V. Multi-Turn Adversary Sessions & Database Telemetry

To validate end-to-end persistence from ingestion through MongoDB Atlas and the React SOC dashboard, scripted multi-turn adversary sessions were executed against `/api/honeypot/incoming`. All identifiers below are synthetic test data.

### A. Database & Session Statistics

#### TABLE IV: MULTI-TURN SESSIONS & DATABASE RECORDS
| Measure | Value in MongoDB Atlas |
| :--- | :--- |
| **Total Recorded Conversations** | **93 Conversations** |
| **Flagged Attacker Profiles** | **50 Profiles** |
| **Multi-Turn Session Depth** | **4 – 7 turns / session** |
| **Mean Engaged Benchmark Delay** | **17.3 s** (56 engaged samples) |

### B. Harvested Test Indicators of Compromise (IOCs)

#### TABLE V: HARVESTED TEST INDICATORS OF COMPROMISE (IOCs)
| Category | Extracted Test Artifacts | Count |
| :--- | :--- | :--- |
| **UPI IDs** | `powerdiscom.bill@sbi`, `electricity.emergency@hdfcbank`, `viptasks.reward@icici`, `cryptotrading88@icici`, `kyc.verification.desk@axisbank` | **5** |
| **Phishing URLs & Deep-Links** | `https://youtube-brand-booster.biz/client9`, `https://cryptotrading-vip.work`, `upi://pay?pa=kyc.verification.desk@axisbank` | **3** |
| **Attacker Aliases** | Officer Sharma, HR Ananya, Crypto Master, Bank KYC Desk | **4** |
| **Automated Firewall Blocks** | Confirmed scammer sender IDs quarantined permanently | — |

### C. Real-World Conversation Case Studies

#### Case Study 1: E-Commerce Order Cancellation Impersonation (Kamla Devi Persona)
- **Attacker (Priya from Amazon Support)**: *"We noticed a ₹47,999 order for an iPhone placed from your account just now. If this wasn't you, please verify here to cancel it before it ships: `http://amazon-orders-help.com/cancel`. Let us know if you need help."*
- **Honeypot (Kamla Devi - Stage 2 UI Trouble)**: *"Beta, I clicked the link but it is showing a blank white screen. Should I click it again?"*
- **Attacker**: *"Sir I am from your bank branch, your account will be debited by mistake. To reverse it, first send ₹1 to verify your UPI: `9876543210@ybl`"*
- **Honeypot (Kamla Devi - Stage 3 Feigned Payment Error)**: *"Beta I typed your UPI ID but it says 'Payment Failed - Beneficiary Bank Busy'. Do you have another UPI ID, QR code, or bank account number so I can send?"*
- **CTI Outcome**: Extracted phishing link and primary UPI ID `9876543210@ybl`. Forced the scammer to attempt alternate payment routing.

#### Case Study 2: YouTube / Google Review Task Scam (Rohan Sharma Persona)
- **Attacker (HR Recruitments)**: *"Part-time job offer! Earn 3000-5000 Rs daily just by liking YouTube videos and rating Google maps. Send message on Telegram @HrPriyaOnline to start."*
- **Honeypot (Rohan Sharma - Eager Student Hook)**: *"Bro, 3000-5000 daily? Sounds good! But I need to know the steps first. Yaar, what's the link?"*
- **Attacker**: *"Please subscribe to our client channel: `https://youtube-brand-booster.biz/client9` and send screenshot."*
- **Honeypot (Rohan Sharma - Fake Completion)**: *"Done bro! Liked and subscribed. Where is my bonus payout?"*
- **Attacker**: *"Congratulations, your trial bonus 150 Rs is ready. To unlock next level task and earn 3000 Rs, send 500 Rs deposit to merchant VIP UPI: `upi://pay?pa=viptasks.reward@icici`"*
- **CTI Outcome**: Extracted Telegram handle `@HrPriyaOnline`, phishing portal, and corporate ICICI mule UPI account.

#### Case Study 3: Multi-Modal Dynamic QR KYC Freeze Scam
- **Attacker (FastPay Verification Desk)**: *"Sir your account KYC is expired. Scan this QR code immediately to complete re-verification or bank account will freeze. [QR Payload: `upi://pay?pa=kyc.verification.desk@axisbank`]"*
- **Honeypot (Kamla Devi - Panic Hook)**: *"Hai ram, account freeze ho jayega? Beta wait I am scanning... error code 403 showing!"*
- **Attacker**: *"Scan this secondary emergency QR code: `upi://pay?pa=emergency.settlement@paytm`"*
- **CTI Outcome**: The multi-modal extractor decoded the NPCI parameters directly from the QR payload buffer, capturing two distinct financial mule accounts from Axis Bank and Paytm.

---

## VI. Discussion and Ethical Considerations

### A. Defense against Adversarial Disengagement
A common pitfall in defensive conversational agents is dialogue looping, where repeated bot excuses trigger attacker suspicion. Our 5-stage state machine prevents repetition by tracking historical dialogue states and generating dynamic technical excuses (e.g., transitioning from app lock confusion $\rightarrow$ fake bank busy error $\rightarrow$ OTP misunderstanding).

### B. Ethical and Operational Safeguards
1. **Whitelist Pass-Through**: Known contacts and whitelisted phone numbers are evaluated before LLM invocation, ensuring personal communications are never intercepted.
2. **Proportional Engagement**: The honeypot strictly engages incoming messages with scam scores $\ge 3$. Safe greetings are placed into Silent Mode, avoiding unnecessary bot activity.
3. **No Financial Exposure**: The honeypot generates syntactically valid but non-functional payment excuses, ensuring zero money transfer or active credential leakage.

---

## VII. Conclusion and Future Scope

This paper introduced an autonomous, agentic honeypot framework capable of real-time scam vector classification, dynamic multi-persona deception, anti-fingerprinting evasion, and structured threat intelligence extraction. By integrating Groq LPU inference with a LangGraph state machine, deterministic stalling stages, URLhaus enrichment, and NPCI-compliant QR URI parsing, the system turns inbound scam messages into structured IOC records at zero marginal API cost. Evaluation across an 80-sample benchmark achieved **98.75% classification accuracy** (**98.21% precision**, **100.00% recall**, **F1 = 0.99**) and **96.36% persona routing accuracy (53/55)**, while scripted multi-turn sessions sustained 4–7 turns and extracted 5 unique test UPI IDs, 3 phishing URLs/deep-links, and 4 adversary aliases.

**Limitations**: The 80-sample benchmark was authored by the team and evaluated in a single run, the multi-turn sessions used synthetic test identifiers, upstream QR/OCR image decoding is external to the n8n text-only trigger, and no human-subject deception study has yet been run.

**Future Scope**: Future extensions will expand evaluation to larger independently collected datasets, integrate reinforcement learning (RL) to optimize stalling length, expand audio synthesis for voice-call honeypots, and automate reporting to the Indian National Cyber Crime Reporting Portal (NCRP).

---

## References

1. P. Kumar, S. Sengupta, and M. V. Salapaka, "Social Engineering in the Age of Conversational AI: Taxonomy, Threat Landscape, and Countermeasures," *IEEE Trans. Inf. Forensics Security*, vol. 18, pp. 1204–1218, 2023.
2. N. Provos, "A Virtual Honeypot Framework," in *Proc. 13th USENIX Security Symposium*, 2004, pp. 1–14.
3. J. Devlin, M.-W. Chang, K. Lee, and K. Toutanova, "BERT: Pre-training of Deep Bidirectional Transformers for Language Understanding," in *Proc. NAACL-HLT*, 2019, pp. 4171–4186.
4. Reserve Bank of India, "Annual Report: Payment and Settlement Systems & Cyber Fraud Trends in UPI Ecosystem," Tech. Rep., 2024.
5. National Payments Corporation of India (NPCI), "Unified Payments Interface (UPI) Procedural Guidelines and Deep Linking Specifications," NPCI Guidelines v3.4, 2023.
6. Abuse.ch, "URLhaus: A Project by Abuse.ch to Share Malicious URLs," [Online]. Available: https://urlhaus.abuse.ch/.
7. LangChain & LangGraph Development Team, "LangGraph: Building Stateful Multi-Agent Applications," 2024. [Online]. Available: https://langchain-ai.github.io/langgraph/.
8. Groq Inc., "Language Processing Units (LPUs) Architecture and Low-Latency LLM Inference Benchmarks," Whitepaper, 2024.
