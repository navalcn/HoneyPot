import { StateGraph, START, END, Annotation } from "@langchain/langgraph";
import { PERSONAS, SCAM_CATEGORIES } from "./config/persona.js";
import { extractAllThreatIntel } from "./utils/extractor.js";
import { calculateHumanDelayBreakdown, injectHumanTypos } from "./utils/antiFingerprint.js";

// 1. Define the conversation state schema
export const AgentState = Annotation.Root({
  chatId: Annotation({
    reducer: (x, y) => y ?? x,
  }),
  messages: Annotation({
    reducer: (x, y) => x.concat(y),
    default: () => [],
  }),
  turnCount: Annotation({
    reducer: (x, y) => y ?? x,
    default: () => 0,
  }),
  scamScore: Annotation({
    reducer: (x, y) => y ?? x,
    default: () => 0,
  }),
  scamCategory: Annotation({
    reducer: (x, y) => y ?? x,
    default: () => "general_fraud",
  }),
  activePersona: Annotation({
    reducer: (x, y) => y ?? x,
    default: () => "KAMLA_DEVI",
  }),
  personaLocked: Annotation({
    reducer: (x, y) => y ?? x,
    default: () => false,
  }),
  stallingStage: Annotation({
    reducer: (x, y) => y ?? x,
    default: () => 1,
  }),
  engagedTurnCount: Annotation({
    reducer: (x, y) => y ?? x,
    default: () => 0,
  }),
  knownIocs: Annotation({
    reducer: (x, y) => y ?? x,
    default: () => null,
  }),
  humanDelayMs: Annotation({
    reducer: (x, y) => y ?? x,
    default: () => 0,
  }),
  delayBreakdown: Annotation({
    reducer: (x, y) => y ?? x,
    default: () => null,
  }),
  shouldEndEarly: Annotation({
    reducer: (x, y) => y ?? x,
    default: () => false,
  }),
  endReason: Annotation({
    reducer: (x, y) => y ?? x,
    default: () => "",
  }),
  error: Annotation({
    reducer: (x, y) => y ?? x,
    default: () => false,
  }),
  scamReason: Annotation({
    reducer: (x, y) => y ?? x,
    default: () => "",
  }),
  reply: Annotation({
    reducer: (x, y) => y ?? x,
    default: () => "",
  }),
  isConversationEnded: Annotation({
    reducer: (x, y) => y ?? x,
    default: () => false,
  }),
  isScam: Annotation({
    reducer: (x, y) => y ?? x,
    default: () => false,
  }),
  confidence: Annotation({
    reducer: (x, y) => y ?? x,
    default: () => 0,
  }),
  classificationReasoning: Annotation({
    reducer: (x, y) => y ?? x,
    default: () => "",
  }),
  threatIntelligence: Annotation({
    reducer: (x, y) => y ?? x,
    default: () => null,
  })
});

// Helper to call Groq API directly with timeout & 429 exponential retry backoff
export async function callGroq({ model, messages, temperature = 0.65 }, retries = 5) {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    throw new Error("GROQ_API_KEY environment variable is not defined in .env");
  }

  const modelToUse = model || process.env.GROQ_MAIN_MODEL || "openai/gpt-oss-20b";

  for (let attempt = 0; attempt < retries; attempt++) {
    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      signal: AbortSignal.timeout(15000),
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: modelToUse,
        messages,
        temperature,
        response_format: { type: "json_object" }
      })
    });

    if (response.status === 429) {
      const backoff = 4000 + attempt * 1500;
      console.warn(`[Groq Rate Limit 429] Waiting ${backoff}ms before retry attempt ${attempt + 1}/${retries}...`);
      await new Promise(r => setTimeout(r, backoff));
      continue;
    }

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`[Groq API Error ${response.status}]:`, errorText);
      throw new Error(`Groq API returned ${response.status}: ${errorText}`);
    }

    const data = await response.json();
    if (!data.choices || data.choices.length === 0) {
      throw new Error("Groq returned no choices in response");
    }

    return data.choices[0].message.content;
  }
  throw new Error("Groq API rate limit exceeded after maximum retries");
}

// Resilient JSON parser (handles markdown fences or extra prose)
function safeParseJson(raw = "") {
  try {
    return JSON.parse(raw);
  } catch {
    const match = String(raw).match(/\{[\s\S]*\}/);
    if (match) return JSON.parse(match[0]);
    throw new Error("Could not parse JSON from Groq response");
  }
}

// Detect Devanagari script or common romanized Hindi tokens so replies stay strictly English
const HINDI_SCRIPT_RE = /[\u0900-\u097F]/;
const ROMAN_HINDI_RE = /\b(arre|arey|beta|betaji|ruko|yaar|bhai|bhaiya|kya|nahi|nahin|karo|kardo|karna|bhejo|bhej|paisa|paise|bijli|mera|meri|tera|acha|accha|darr|suno|abhi|kaunsa|kaun|hoon|jayegi|jayega|lagta|raha|rahi|dukan|bataya|pooch|baad|kal|thoda|wala|wale|liye|dekh|chahiye|milega|sachme)\b/i;

export function containsHindi(text = "") {
  if (!text || typeof text !== "string") return false;
  return HINDI_SCRIPT_RE.test(text) || ROMAN_HINDI_RE.test(text);
}

// Clean stray markdown/wrapping quotes the model sometimes adds
function cleanReplyText(text = "") {
  return String(text)
    .replace(/^["'`]+|["'`]+$/g, "")
    .replace(/\*\*/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// Word-level Jaccard similarity to catch near-duplicate bot replies deterministically
export function replySimilarity(a = "", b = "") {
  const toWords = (s) => new Set(
    String(s).toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(w => w.length > 2)
  );
  const setA = toWords(a);
  const setB = toWords(b);
  if (setA.size === 0 || setB.size === 0) return 0;
  let overlap = 0;
  for (const w of setA) if (setB.has(w)) overlap++;
  return overlap / (setA.size + setB.size - overlap);
}

// Build explicit awareness text of what the sender ALREADY provided so the bot never asks twice
function buildKnownIocContext(knownIocs, turnCount, latestAttackerMsg = "") {
  const upis = (knownIocs?.upiIds || []).filter(Boolean);
  const banks = (knownIocs?.bankAccounts || []).filter(Boolean);
  const links = (knownIocs?.links || []).filter(Boolean);
  const phones = (knownIocs?.phoneNumbers || []).filter(Boolean);
  const handles = (knownIocs?.handles || []).filter(Boolean);

  // Also do a fast inline scan of the latest message (before async extraction catches up!)
  const inlineUpi = latestAttackerMsg.match(/[a-zA-Z0-9.\-_]{2,64}@(okaxis|oksbi|okhdfcbank|okicici|sbi|axisbank|ybl|paytm|upi|axl|ibl|apl|hdfcbank|icici|kotak)/gi) || [];
  const inlineUrl = latestAttackerMsg.match(/https?:\/\/[^\s"'<>.,;!?)]+/gi) || [];
  const inlineBank = latestAttackerMsg.match(/\b\d{11,18}\b/g) || [];
  const inlineIfsc = latestAttackerMsg.match(/\b[A-Z]{4}0[A-Z0-9]{6}\b/gi) || [];

  const allUpis = [...new Set([...upis, ...inlineUpi.map(x => x.toLowerCase())])];
  const allBanks = [...new Set([...banks, ...inlineBank])];
  const allLinks = [...new Set([...links, ...inlineUrl])];

  const lines = [];
  if (allUpis.length > 0) lines.push(`- UPI IDs ALREADY received: ${allUpis.join(", ")}`);
  if (allBanks.length > 0) lines.push(`- Bank Account(s) ALREADY received: ${allBanks.join(", ")}${inlineIfsc.length ? ` (IFSC: ${inlineIfsc.join(", ")})` : ""}`);
  if (allLinks.length > 0) lines.push(`- Link(s) ALREADY received: ${allLinks.join(", ")}`);
  if (phones.length > 0) lines.push(`- Phone(s) ALREADY received: ${phones.join(", ")}`);
  if (handles.length > 0) lines.push(`- Handle(s) ALREADY received: ${handles.join(", ")}`);

  const totalPaymentMethods = allUpis.length + allBanks.length;
  let nextGoal;
  if (turnCount <= 1 && totalPaymentMethods === 0 && allLinks.length === 0) {
    nextGoal = "GOAL: First reaction only! Sound genuinely surprised/curious/worried/greedy depending on persona. Ask HOW it works or WHAT to do next. Do NOT ask for bank account, IFSC, or UPI ID yet!";
  } else if (totalPaymentMethods === 0 && allLinks.length > 0) {
    nextGoal = `GOAL: Mention the link (${allLinks[0]}) briefly (e.g. blank screen / won't load / asking weird permissions) and ask if there is a simpler way or direct payment ID.`;
  } else if (totalPaymentMethods === 0) {
    nextGoal = "GOAL: Act willing but confused, and naturally ask where to pay or check details.";
  } else if (totalPaymentMethods === 1) {
    nextGoal = `GOAL: DO NOT ask for what they already sent! Pretend you just tried the ${allUpis.length ? `UPI (${allUpis[0]})` : `bank account (${allBanks[0]})`} and hit a realistic error (server busy / limit / beneficiary mismatch). Ask gently for an alternative backup option.`;
  } else {
    nextGoal = `GOAL: They ALREADY gave BOTH UPI and bank details (${allUpis.join(", ")} & ${allBanks.join(", ")}). NEVER ask for a UPI ID, QR code, or bank account again! Instead react to the latest message directly — ask to double-check the exact payee name/company name/official phone number/receipt, or say your app logged out / OTP hasn't arrived / need 5 mins to confirm with family or accountant.`;
  }

  return `\nWHAT THE SENDER ALREADY SHARED (DO NOT ASK FOR THESE AGAIN):\n${lines.length ? lines.join("\n") : "- Nothing extracted yet."}\n${nextGoal}`;
}

// Deterministic 5-stage stalling progression based on engaged scam turns (not counting "hi")
function computeStallingStage(engagedTurnCount = 1) {
  if (engagedTurnCount <= 2) return 1; // Hook & Natural Reaction
  if (engagedTurnCount <= 4) return 2; // Technical Friction / React to link or first ID
  if (engagedTurnCount <= 7) return 3; // Staged Payment Failure / Verification delay
  if (engagedTurnCount < 12) return 4; // OTP / Double-check / Official proof stall
  return 5;                            // Proper Natural Disengagement
}

const STAGE_DIRECTIVES = {
  1: "Stage 1 (Natural Reaction): React like a real human receiving this for the first time. Stay brief and believable.",
  2: "Stage 2 (Friction): Engage directly with the sender's specific latest message (link/ID/claim). Show slight confusion or app trouble.",
  3: "Stage 3 (Stall): Simulate a realistic delay (limit error / payee name mismatch / waiting for shop/family confirmation) tailored to what they just sent.",
  4: "Stage 4 (Verification Stall): Ask for official confirmation details (name, GST/ID, alternate phone) or say SMS/app timed out.",
  5: "Stage 5 (Proper Closing): End the conversation politely and believably in character with a concrete real-life excuse."
};

const GOODBYE_CONFIG = {
  KAMLA_DEVI: {
    scam: "Write a short, natural 1-2 sentence closing message in PURE ENGLISH as Kamla Devi (65yo retired teacher) referencing what just happened in the chat. Give a believable excuse (grandson just came home / power went off / phone battery at 2% / doctor appointment) and say you will have your grandson check and call back tomorrow. NO Hindi.",
    benign: "Write a short polite closing sentence in pure English as Kamla Devi wrapping up the chat. NO Hindi.",
    fallbackScam: "Oh dear my phone battery is at 2% and my grandson just walked in... I will ask him to check this properly and get back tomorrow, thank you.",
    fallbackBenign: "Thank you dear, my family will handle this chat from here. Take care."
  },
  ROHAN_SHARMA: {
    scam: "Write a short, natural 1-2 sentence closing message in PURE ENGLISH with Indian college slang as Rohan Sharma (21yo student) referencing what just happened. Give a believable excuse (phone about to die / warden calling / lecture starting / hostel wifi died) and say you'll ping later after checking with your friend. NO Hindi.",
    benign: "Write a short casual closing line in pure English as Rohan Sharma wrapping up. NO Hindi.",
    fallbackScam: "bro my phone is at 1% and prof just walked into class, super bad timing... i'll check with my roommate and ping u later",
    fallbackBenign: "alright bro got it, will catch up later"
  },
  RAJESH_UNCLE: {
    scam: "Write a short, natural 1-2 sentence closing message in PURE ENGLISH Indian business tone as Rajesh Gupta (52yo shopkeeper) referencing what just happened. Give a believable excuse (closing the shop / customer rush / accountant asked to verify first) and say you will revert back tomorrow. NO Hindi.",
    benign: "Write a short polite closing line in pure English as Rajesh Gupta ending the chat. NO Hindi.",
    fallbackScam: "Sir closing the shop just now and my accountant asked me to verify everything once in the morning. I will revert back to you tomorrow, thank you.",
    fallbackBenign: "Thank you sir, we will speak again later. Good day."
  }
};

// Helper to determine persona based on category or state
function resolvePersonaId(category, currentPersonaId) {
  if (category === "job_offer" || category === "part_time_task" || category === "youtube_rating" || category === "work_from_home" || category === "telegram_task") {
    return "ROHAN_SHARMA";
  }
  if (category === "crypto_investment" || category === "forex_trading" || category === "stock_tips" || category === "high_returns" || category === "ponzi") {
    return "RAJESH_UNCLE";
  }
  if (currentPersonaId && PERSONAS[currentPersonaId] && category === "general_fraud") {
    return currentPersonaId;
  }
  return "KAMLA_DEVI";
}

// Rewrites a reply once into pure English if the LLM accidentally slipped in Hindi
async function rewriteToEnglishIfNeeded(reply, personaObj) {
  if (!reply || !containsHindi(reply)) return reply;
  console.warn(`[English Guard] Detected Hindi in reply ("${reply.slice(0, 60)}..."), rewriting to pure English.`);
  try {
    const raw = await callGroq({
      temperature: 0.4,
      messages: [
        {
          role: "system",
          content: `Rewrite the message below into PURE natural Indian ENGLISH matching ${personaObj.name}'s style. Keep the exact same meaning and short length (1-2 sentences). ZERO Hindi words (no arre, beta, yaar, bhai, ruko, hai ram, kya, etc.). Return JSON: {"reply": "<english text>"}`
        },
        { role: "user", content: reply }
      ]
    });
    const parsed = safeParseJson(raw);
    const rewritten = cleanReplyText(parsed.reply || "");
    if (rewritten && !containsHindi(rewritten)) {
      return rewritten;
    }
  } catch (err) {
    console.warn("[English Guard] Rewrite failed:", err.message);
  }
  return reply;
}

// 2. Single-Pass Turn: Scam Category + Score + Dynamic Persona Reply in ONE fast Groq request
async function processTurnNode(state) {
  const effectiveEngagedTurns = (state.engagedTurnCount || 0) + 1;
  const stallingStage = computeStallingStage(effectiveEngagedTurns);
  try {
    const currentPersona = PERSONAS[state.activePersona] || PERSONAS.KAMLA_DEVI;
    const lockInstruction = state.personaLocked
      ? `PERSONA LOCK ACTIVE: You MUST keep "activePersona": "${currentPersona.id}" and reply strictly in ${currentPersona.name}'s English voice.`
      : `Select the optimal "activePersona":
   - "ROHAN_SHARMA" for job, task, work-from-home, YouTube rating scams.
   - "RAJESH_UNCLE" for crypto, stock, investment, trading scams.
   - "KAMLA_DEVI" for bill threats, authority, bank KYC, card blocking, or general fraud.`;

    // Collect last 4 honeypot replies to prevent robotic looping
    const recentBotReplies = state.messages
      .filter(m => !(m.role === 'user' || m.role === 'attacker' || m.role === 'human'))
      .slice(-4)
      .map(m => (m.content || m.text || '').trim())
      .filter(Boolean);

    const latestAttackerMsg = [...state.messages]
      .reverse()
      .find(m => (m.role === 'user' || m.role === 'attacker' || m.role === 'human'))?.content || '';

    const iocContext = buildKnownIocContext(state.knownIocs, effectiveEngagedTurns, latestAttackerMsg);

    const antiRepeatNote = recentBotReplies.length > 0
      ? `\nANTI-REPETITION RULE (CRITICAL): NEVER reuse phrases, sentence structure, or excuses from your previous replies:\n${recentBotReplies.map((r, i) => `  ${i + 1}. "${r}"`).join('\n')}`
      : "";

    const earlyCloseRule = effectiveEngagedTurns >= 6
      ? `\nCONVERSATION END RULE: If the attacker is repeating the same demand with NO new details, threatens/abuses you, or says goodbye, you may set "shouldEnd": true with a brief "endReason". Otherwise keep stalling with "shouldEnd": false.`
      : `\nCONVERSATION END RULE: Keep "shouldEnd": false so the honeypot continues stalling.`;

    const systemPrompt = `You are an AI-driven deceptive honeypot defense system with three Indian-English personas.
Available Personas:
1. KAMLA_DEVI: 65yo retired English teacher in Bengaluru. Polite, anxious, clumsy with apps. Uses pure Indian English.
2. ROHAN_SHARMA: 21yo broke engineering student in a hostel. Eager for quick cash. Uses Indian Gen-Z English slang ("bro", "dude", "boss", "fr?", "rn", "ss", "pls").
3. RAJESH_UNCLE: 52yo textile shop owner in Surat. Practical, cautious businessman interested in safe returns. Uses casual Indian business English.

Active Default Persona: ${currentPersona.name} (${currentPersona.id})
Active Persona Directive:
${currentPersona.systemPrompt}

Current Stalling Stage: ${STAGE_DIRECTIVES[stallingStage]}${iocContext}${antiRepeatNote}${earlyCloseRule}

---
CRITICAL OPERATIONAL INSTRUCTIONS:
1. Reply STRICTLY in ENGLISH (natural Indian English + persona slang). ZERO Hindi or Devanagari words.
2. React SPECIFICALLY to what the sender just wrote in their latest message — never send a generic canned reply.
3. Keep it SHORT and natural (1–2 short lines, 8–22 words). Vary sentence openings.
4. Classify the message into "scamCategory": ${JSON.stringify(SCAM_CATEGORIES)}.
5. ${lockInstruction}
6. Score scam / fraud risk from 0 to 10 ("scamScore").
7. SILENT MODE RULE: If the user's message is merely a generic greeting (e.g., "Hi", "Hello", "test") with NO scam intent (scamScore <= 2):
   - Set "reply": null and "shouldEnd": false. Stay silent until intent is revealed.

You MUST respond strictly with a valid JSON object:
{
  "scamScore": <number 0-10>,
  "scamCategory": "<category_string>",
  "activePersona": "<KAMLA_DEVI | ROHAN_SHARMA | RAJESH_UNCLE>",
  "scamReason": "<single concise sentence explaining the indicator>",
  "shouldEnd": <true | false>,
  "endReason": "<short reason if shouldEnd is true, else empty string>",
  "reply": "<pure English persona reply reacting directly to the latest message OR null if neutral greeting>"
}`;

    const formattedMessages = [
      { role: "system", content: systemPrompt },
      ...state.messages.map(m => ({
        role: (m.role === 'user' || m.role === 'attacker' || m.role === 'human') ? 'user' : 'assistant',
        content: m.content || m.text || ''
      }))
    ];

    console.log(`[Groq LPU] Processing turn for chatId: ${state.chatId} (Stage ${stallingStage}, Engaged #${effectiveEngagedTurns})...`);
    const rawContent = await callGroq({
      messages: formattedMessages,
      temperature: 0.82
    });

    const parsed = safeParseJson(rawContent);
    const scamScore = typeof parsed.scamScore === 'number' ? Math.min(10, Math.max(0, parsed.scamScore)) : 0;
    const scamCategory = (parsed.scamCategory && SCAM_CATEGORIES.includes(parsed.scamCategory))
      ? parsed.scamCategory
      : (state.scamCategory || "general_fraud");

    const selectedPersonaId = state.personaLocked
      ? currentPersona.id
      : (parsed.activePersona && PERSONAS[parsed.activePersona]
          ? parsed.activePersona
          : resolvePersonaId(scamCategory, state.activePersona));

    const personaObj = PERSONAS[selectedPersonaId] || PERSONAS.KAMLA_DEVI;
    const scamReason = parsed.scamReason || "Evaluated conversation indicators.";
    const shouldEndEarly = Boolean(parsed.shouldEnd) && effectiveEngagedTurns >= 6 && scamScore >= 3;
    const endReason = shouldEndEarly ? String(parsed.endReason || "Conversation stalled out naturally.") : "";

    // Enforce silent mode for neutral greetings (score <= 2)
    let reply = parsed.reply;
    if (scamScore <= 2 || reply === "null" || reply === null || reply === "" || reply === undefined) {
      reply = null;
    } else {
      reply = cleanReplyText(reply);

      // Hard anti-repetition check: if the reply is too similar to any recent bot reply, force a fresh rewrite!
      const isDuplicate = recentBotReplies.some(prev => replySimilarity(reply, prev) >= 0.50);
      if (isDuplicate) {
        console.warn(`[Anti-Repeat] Near-duplicate reply detected ("${reply}"), regenerating fresh response...`);
        try {
          const retryRaw = await callGroq({
            temperature: 0.95,
            messages: [
              {
                role: "system",
                content: `${personaObj.systemPrompt}\n${iocContext}\n\nREJECTED DRAFT (too similar to previous messages): "${reply}"\nDo NOT reuse words/structure from:\n${recentBotReplies.map(r => `- "${r}"`).join('\n')}\nWrite a COMPLETELY DIFFERENT, natural 1-sentence pure English reaction specifically addressing the sender's latest message.\nRespond strictly with JSON: {"reply": "<new reply>"}`
              },
              {
                role: "user",
                content: `Sender's latest message: "${latestAttackerMsg}"`
              }
            ]
          });
          const retryParsed = safeParseJson(retryRaw);
          const fresh = cleanReplyText(retryParsed.reply || "");
          if (fresh && !recentBotReplies.some(prev => replySimilarity(fresh, prev) >= 0.55)) {
            reply = fresh;
          }
        } catch (retryErr) {
          console.warn("[Anti-Repeat] Rewrite failed:", retryErr.message);
        }
      }

      reply = await rewriteToEnglishIfNeeded(reply, personaObj);
    }

    // Apply Anti-Fingerprinting: persona-tuned English typos & length-dependent delay breakdown
    let delayBreakdown = null;
    let humanDelayMs = 0;
    if (reply) {
      const typoProb = selectedPersonaId === "ROHAN_SHARMA" ? 0.45 : (selectedPersonaId === "KAMLA_DEVI" ? 0.35 : 0.25);
      reply = injectHumanTypos(reply, typoProb, selectedPersonaId);
      delayBreakdown = calculateHumanDelayBreakdown(reply, selectedPersonaId, latestAttackerMsg);
      humanDelayMs = delayBreakdown.totalMs;
    }

    console.log(`[Groq Turn Result] Score: ${scamScore}/10 | Category: ${scamCategory} | Persona: ${selectedPersonaId} | Stage: ${stallingStage}${shouldEndEarly ? ' | EARLY_CLOSE' : ''}`);
    if (delayBreakdown) {
      console.log(`[Anti-Fingerprint] Delay: ${humanDelayMs}ms (read=${delayBreakdown.readingMs}ms, think=${delayBreakdown.thinkingMs}ms, type=${delayBreakdown.typingMs}ms, jitter=${delayBreakdown.jitterMs}ms)`);
    }
    console.log(`[Persona Reply]: ${reply ? `"${reply}"` : '(Silent Mode - No reply sent)'}`);

    return {
      scamScore,
      scamCategory,
      activePersona: selectedPersonaId,
      stallingStage,
      humanDelayMs,
      delayBreakdown,
      shouldEndEarly,
      endReason,
      scamReason,
      reply,
      error: false,
      messages: reply ? [{ role: 'assistant', content: reply }] : []
    };
  } catch (error) {
    console.error("Error in Groq processTurnNode:", error.message);
    return {
      scamScore: 0,
      scamCategory: state.scamCategory || "general_fraud",
      activePersona: state.activePersona || "KAMLA_DEVI",
      stallingStage,
      humanDelayMs: 0,
      delayBreakdown: null,
      shouldEndEarly: false,
      endReason: "",
      scamReason: "Fallback due to service error.",
      reply: null,
      error: true,
      messages: []
    };
  }
}

// 3. Classification, Intel Extraction & Proper Context-Aware Conversation Ending
async function classificationNode(state) {
  console.log(`[Groq] Classification & closing triggered for chatId: ${state.chatId}${state.endReason ? ` (${state.endReason})` : ''}`);
  const activePersonaId = (state.activePersona && PERSONAS[state.activePersona]) ? state.activePersona : "KAMLA_DEVI";
  const activePersonaObj = PERSONAS[activePersonaId];
  const goodbyeCfg = GOODBYE_CONFIG[activePersonaId] || GOODBYE_CONFIG.KAMLA_DEVI;

  try {
    const transcriptText = state.messages
      .map(m => `${(m.role === 'user' || m.role === 'attacker') ? 'Attacker' : activePersonaObj.name}: ${m.content || m.text}`)
      .join('\n');

    const classificationPrompt = [
      {
        role: "system",
        content: `You are an expert cybersecurity fraud analyst. Review the transcript between an attacker and ${activePersonaObj.name} (honeypot persona). Classify whether the attacker is attempting a scam.
Respond ONLY with a valid JSON object:
{"isScam": true/false, "confidence": <0.0 to 1.0>, "reasoning": "<detailed reasoning>"}`
      },
      {
        role: "user",
        content: `Transcript:\n${transcriptText}`
      }
    ];

    console.log("[Groq] Running final classification...");
    const rawClassify = await callGroq({
      model: process.env.GROQ_MAIN_MODEL || "openai/gpt-oss-20b",
      messages: classificationPrompt,
      temperature: 0.1
    });

    let isScam = state.scamScore >= 6;
    let confidence = 0.9;
    let reasoning = "Suspected fraudulent communication pattern.";

    try {
      const parsed = safeParseJson(rawClassify);
      isScam = Boolean(parsed.isScam);
      confidence = typeof parsed.confidence === 'number' ? parsed.confidence : 0.9;
      reasoning = parsed.reasoning || reasoning;
    } catch (e) {
      console.warn("JSON parse warning in classification:", e.message);
    }

    console.log(`Classification → isScam: ${isScam}, Confidence: ${confidence}`);

    let threatIntel = null;
    if (isScam) {
      const turnsForExtraction = state.messages.map(m => ({
        role: (m.role === 'user' || m.role === 'attacker') ? 'attacker' : 'honeypot',
        text: m.content || m.text || ''
      }));
      threatIntel = await extractAllThreatIntel(turnsForExtraction);
    }

    // Generate a proper, context-aware PURE ENGLISH closing line referencing the recent chat
    let disengagementReply = "";
    try {
      const recentContext = state.messages
        .slice(-6)
        .map(m => `${(m.role === 'user' || m.role === 'attacker') ? 'Sender' : activePersonaObj.name}: ${m.content || m.text}`)
        .join('\n');

      const rawGoodbye = await callGroq({
        messages: [
          {
            role: "system",
            content: `${activePersonaObj.systemPrompt}\n\nTASK: ${isScam ? goodbyeCfg.scam : goodbyeCfg.benign}\nRespond strictly with JSON: {"reply": "<closing message>"}`
          },
          {
            role: "user",
            content: `Recent conversation:\n${recentContext}\n\nReason for ending: ${state.endReason || "Reached end of conversation."}\nWrite your final natural closing message now.`
          }
        ],
        temperature: 0.65
      });
      const parsedGoodbye = safeParseJson(rawGoodbye);
      disengagementReply = cleanReplyText(parsedGoodbye.reply || "");
      if (disengagementReply) {
        disengagementReply = await rewriteToEnglishIfNeeded(disengagementReply, activePersonaObj);
        disengagementReply = injectHumanTypos(disengagementReply, 0.25, activePersonaId);
      } else {
        disengagementReply = isScam ? goodbyeCfg.fallbackScam : goodbyeCfg.fallbackBenign;
      }
    } catch {
      disengagementReply = isScam ? goodbyeCfg.fallbackScam : goodbyeCfg.fallbackBenign;
    }

    // Compute realistic typing delay for the closing message too
    const latestAttackerMsg = [...state.messages].reverse().find(m => (m.role === 'user' || m.role === 'attacker' || m.role === 'human'))?.content || '';
    const closingDelay = calculateHumanDelayBreakdown(disengagementReply, activePersonaId, latestAttackerMsg);

    return {
      isConversationEnded: true,
      isScam,
      confidence,
      classificationReasoning: reasoning,
      threatIntelligence: threatIntel,
      stallingStage: 5,
      humanDelayMs: closingDelay.totalMs,
      delayBreakdown: closingDelay,
      endReason: state.endReason || "Max stalling turns reached.",
      reply: disengagementReply,
      messages: [{ role: 'assistant', content: disengagementReply }]
    };

  } catch (error) {
    console.error("Error in Groq classificationNode:", error.message);
    const fallbackReply = state.scamScore >= 6 ? goodbyeCfg.fallbackScam : goodbyeCfg.fallbackBenign;
    return {
      isConversationEnded: true,
      isScam: state.scamScore >= 6,
      confidence: 0.8,
      classificationReasoning: "Fallback classification due to service error.",
      threatIntelligence: null,
      stallingStage: 5,
      reply: fallbackReply
    };
  }
}

// 4. Conditional router
function routeConversation(state) {
  const maxTurns = 12;
  console.log(`Routing → Turn: ${state.turnCount}/${maxTurns}, Score: ${state.scamScore}${state.shouldEndEarly ? ', EarlyEnd=true' : ''}`);

  if (state.turnCount >= maxTurns || state.shouldEndEarly) {
    console.log("Disengagement condition reached. Routing to final classification & proper closing.");
    return "classify";
  }
  return "end";
}

// 5. Build the State Graph
const graphBuilder = new StateGraph(AgentState)
  .addNode("processTurn", processTurnNode)
  .addNode("classification", classificationNode)
  .addEdge(START, "processTurn")
  .addConditionalEdges("processTurn", routeConversation, {
    classify: "classification",
    end: END
  })
  .addEdge("classification", END);

const honeypotGraph = graphBuilder.compile();

/**
 * Runner function invoked by the Express controller.
 */
export const runHoneypotAgent = async ({ chatId, turns, turnCount, engagedTurnCount = 0, knownIocs = null, activePersona, scamCategory, personaLocked = false }) => {
  const messages = turns.map(t => ({
    role: t.role === "attacker" ? "user" : "assistant",
    content: t.text
  }));

  const resolvedTurnCount = turnCount ?? Math.ceil(turns.length / 2);

  const responseState = await honeypotGraph.invoke({
    chatId,
    messages,
    turnCount: resolvedTurnCount,
    engagedTurnCount: engagedTurnCount || 0,
    knownIocs,
    activePersona: (activePersona && PERSONAS[activePersona]) ? activePersona : "KAMLA_DEVI",
    scamCategory: scamCategory || "general_fraud",
    personaLocked: Boolean(personaLocked),
  });

  return {
    reply: responseState.reply,
    scamScore: responseState.scamScore,
    scamCategory: responseState.scamCategory,
    activePersona: responseState.activePersona,
    stallingStage: responseState.stallingStage,
    humanDelayMs: responseState.humanDelayMs,
    delayBreakdown: responseState.delayBreakdown,
    endReason: responseState.endReason,
    scamReason: responseState.scamReason,
    isConversationEnded: responseState.isConversationEnded,
    isScam: responseState.isScam,
    confidence: responseState.confidence,
    classificationReasoning: responseState.classificationReasoning,
    threatIntelligence: responseState.threatIntelligence,
    error: Boolean(responseState.error)
  };
};
