/**
 * Anti-Fingerprinting and Human Behavioral Simulation Utilities
 *
 * 1. Simulates realistic human response latency scaled to BOTH incoming message length
 *    (reading + deliberation) and outgoing reply length (typing speed + word pauses + jitter).
 * 2. Injects natural, persona-specific English spelling mistakes & mobile shorthand
 *    WITHOUT ever corrupting URLs, UPI IDs, emails, or phone numbers.
 */

// Persona-tuned English mobile typo & shorthand patterns (non-global to avoid stateful lastIndex bugs)
const COMMON_TYPOS = [
  { match: /\bplease\b/i, replacements: ["pls", "plz", "pleas"] },
  { match: /\bpayment\b/i, replacements: ["paymnt", "paymet", "pymnt"] },
  { match: /\baccount\b/i, replacements: ["accont", "accnt", "acount"] },
  { match: /\btransfer\b/i, replacements: ["trnsfer", "transfr"] },
  { match: /\bbank\b/i, replacements: ["bnk", "banck"] },
  { match: /\bmessage\b/i, replacements: ["msg", "mesage"] },
  { match: /\bnumber\b/i, replacements: ["numbr", "nmbr", "no"] },
  { match: /\breceive\b/i, replacements: ["recieve", "recive"] },
  { match: /\bhelp\b/i, replacements: ["hlp", "hepl"] },
  { match: /\bminute\b/i, replacements: ["min", "minut", "mnt"] },
  { match: /\bminutes\b/i, replacements: ["mins", "minuts"] },
  { match: /\bproblem\b/i, replacements: ["problm", "prblm"] },
  { match: /\bfailed\b/i, replacements: ["faild", "faield"] },
  { match: /\berror\b/i, replacements: ["eror", "err"] },
  { match: /\bwaiting\b/i, replacements: ["waitng", "wating"] },
  { match: /\bsorry\b/i, replacements: ["sry", "sory"] },
  { match: /\bsecond\b/i, replacements: ["sec", "secnd"] },
  { match: /\bbecause\b/i, replacements: ["bcz", "becoz", "becuse"] },
  { match: /\breally\b/i, replacements: ["realy", "rlly"] },
  { match: /\bgetting\b/i, replacements: ["geting", "gtting"] },
  { match: /\bopening\b/i, replacements: ["opning", "opnening"] },
  { match: /\bloading\b/i, replacements: ["loadng", "loaidng"] },
  { match: /\bsending\b/i, replacements: ["sendng", "snding"] },
  { match: /\bcheck\b/i, replacements: ["chek", "chck"] },
  { match: /\bverify\b/i, replacements: ["verfy", "varify"] },
  { match: /\burgent\b/i, replacements: ["urget", "urgnt"] },
  { match: /\bmobile\b/i, replacements: ["mob", "mobil"] },
  { match: /\bphone\b/i, replacements: ["fone", "phn"] },
  { match: /\bshowing\b/i, replacements: ["showng", "shwing"] },
  { match: /\btomorrow\b/i, replacements: ["tomorow", "tmrw"] },
  { match: /\bdetails\b/i, replacements: ["detail", "detials"] },
  { match: /\bworking\b/i, replacements: ["workng", "wrking"] },
  { match: /\bglasses\b/i, replacements: ["glases", "gasses"] },
  { match: /\bscanner\b/i, replacements: ["scaner", "scnr"] },
  { match: /\bnetwork\b/i, replacements: ["netwrk", "netwrok"] },
  { match: /\bmoney\b/i, replacements: ["mony", "mney"] },
  { match: /\bfriend\b/i, replacements: ["frnd", "freind"] }
];

const STUDENT_SHORTHAND = [
  { match: /\byour\b/i, replacements: ["ur"] },
  { match: /\byou\b/i, replacements: ["u"] },
  { match: /\bright now\b/i, replacements: ["rn"] },
  { match: /\baccount\b/i, replacements: ["acc"] },
  { match: /\bscreenshot\b/i, replacements: ["ss"] },
  { match: /\bmessage\b/i, replacements: ["msg"] },
  { match: /\bprobably\b/i, replacements: ["prob"] },
  { match: /\bmaybe\b/i, replacements: ["mb"] }
];

// Protect URLs, UPI IDs, emails, and long numbers from typo corruption
const PROTECTED_TOKEN_RE = /(https?:\/\/\S+|upi:\/\/\S+|[a-zA-Z0-9.\-_]+@[a-zA-Z0-9.\-]+|\+?\d[\d\-\s]{6,}\d)/gi;

/**
 * Standard Box-Muller transform for generating normally distributed values
 */
function randomGaussian(mean = 0, stdev = 1) {
  const u1 = Math.max(1e-7, 1.0 - Math.random());
  const u2 = 1.0 - Math.random();
  const randStdNormal = Math.sqrt(-2.0 * Math.log(u1)) * Math.sin(2.0 * Math.PI * u2);
  return mean + stdev * randStdNormal;
}

/**
 * Computes realistic human delay breakdown (in milliseconds) scaling strongly with
 * both incoming message length (reading) and outgoing reply length (typing).
 * Clamped to [3800, 22000] ms so real chats feel delayed without timing out webhooks.
 */
export function calculateHumanDelayBreakdown(replyText = "", personaId = "KAMLA_DEVI", incomingText = "") {
  if (!replyText) {
    return { readingMs: 0, thinkingMs: 0, typingMs: 0, jitterMs: 0, totalMs: 0, incomingChars: 0, replyChars: 0 };
  }

  const incomingLength = (typeof incomingText === "string" ? incomingText.trim().length : 0) || 40;
  const replyLength = replyText.trim().length;
  const wordCount = replyText.trim().split(/\s+/).filter(Boolean).length;

  let readMsPerChar;
  let thinkingMean, thinkingStdev, thinkingFloor;
  let typeMsPerCharMean, typeMsPerCharStdev, typeFloor;
  let wordPauseMean, wordPauseStdev;
  let appPauseChance, appPauseMean;

  if (personaId === "KAMLA_DEVI") {
    // Elderly reader: slower comprehension + finds glasses + single-finger typing
    readMsPerChar = Math.max(18, randomGaussian(32, 6));
    thinkingMean = 3400; thinkingStdev = 900; thinkingFloor = 1800;
    typeMsPerCharMean = 125; typeMsPerCharStdev = 22; typeFloor = 85;
    wordPauseMean = 175; wordPauseStdev = 35;
    appPauseChance = 0.35; appPauseMean = 2400;
  } else if (personaId === "ROHAN_SHARMA") {
    // College student: fast reading, quick dual-thumb typing
    readMsPerChar = Math.max(10, randomGaussian(16, 4));
    thinkingMean = 1400; thinkingStdev = 450; thinkingFloor = 700;
    typeMsPerCharMean = 52; typeMsPerCharStdev = 10; typeFloor = 35;
    wordPauseMean = 95; wordPauseStdev = 22;
    appPauseChance = 0.25; appPauseMean = 1500;
  } else {
    // Rajesh Gupta: careful business reading, moderate index-finger typing
    readMsPerChar = Math.max(14, randomGaussian(24, 5));
    thinkingMean = 2500; thinkingStdev = 700; thinkingFloor = 1300;
    typeMsPerCharMean = 88; typeMsPerCharStdev = 16; typeFloor = 60;
    wordPauseMean = 135; wordPauseStdev = 28;
    appPauseChance = 0.30; appPauseMean = 1900;
  }

  // Cap reading component for giant copy-pasted spam walls while keeping strong length scaling
  const readingMs = Math.round(Math.min(incomingLength, 320) * readMsPerChar);
  const thinkingMs = Math.round(Math.max(thinkingFloor, randomGaussian(thinkingMean, thinkingStdev)));
  const typeRate = Math.max(typeFloor, randomGaussian(typeMsPerCharMean, typeMsPerCharStdev));
  const wordPauses = wordCount * Math.max(45, randomGaussian(wordPauseMean, wordPauseStdev));
  const typingMs = Math.round((replyLength * typeRate) + wordPauses);
  const jitterMs = Math.round(Math.random() < appPauseChance ? Math.max(400, randomGaussian(appPauseMean, 550)) : 0);

  const rawTotal = readingMs + thinkingMs + typingMs + jitterMs;
  const totalMs = Math.min(Math.max(rawTotal, 3800), 22000);

  return {
    readingMs,
    thinkingMs,
    typingMs,
    jitterMs,
    totalMs,
    incomingChars: incomingLength,
    replyChars: replyLength
  };
}

/**
 * Backward-compatible numeric helper returning only total delay in milliseconds.
 */
export function calculateHumanDelay(replyText = "", personaId = "KAMLA_DEVI", incomingText = "") {
  return calculateHumanDelayBreakdown(replyText, personaId, incomingText).totalMs;
}

/**
 * Injects subtle, realistic English spelling mistakes & mobile shorthand
 * without touching URLs, UPI IDs, emails, or phone numbers.
 *
 * @param {string} text - Clean reply from LLM
 * @param {number} probability - Base chance per rule attempt (default 0.35)
 * @param {string} personaId - Optional persona for style tuning
 * @returns {string} Text with natural imperfections
 */
export function injectHumanTypos(text = "", probability = 0.35, personaId = "KAMLA_DEVI") {
  if (!text || typeof text !== "string") return text;

  // Mask protected tokens (URLs, UPI IDs, phone numbers)
  const placeholders = [];
  let masked = text.replace(PROTECTED_TOKEN_RE, (match) => {
    const idx = placeholders.push(match) - 1;
    return `__PROT_${idx}__`;
  });

  const maxEdits = personaId === "ROHAN_SHARMA" ? 2 : (personaId === "KAMLA_DEVI" ? 2 : 1);
  let editsApplied = 0;

  // Build candidate pool in shuffled order so early words aren't always the only ones changed
  const pool = personaId === "ROHAN_SHARMA"
    ? [...STUDENT_SHORTHAND, ...COMMON_TYPOS]
    : [...COMMON_TYPOS];

  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  for (const rule of pool) {
    if (editsApplied >= maxEdits) break;
    if (rule.match.test(masked) && Math.random() < probability) {
      const choice = rule.replacements[Math.floor(Math.random() * rule.replacements.length)];
      masked = masked.replace(rule.match, choice);
      editsApplied++;
    }
  }

  // Subtle apostrophe drop (e.g. don't -> dont, I'm -> Im)
  if (Math.random() < (personaId === "ROHAN_SHARMA" ? 0.55 : 0.30)) {
    masked = masked.replace(/([a-zA-Z])'([a-zA-Z])/g, "$1$2");
  }

  // Subtle casual lowercase start for Rohan Sharma
  if (personaId === "ROHAN_SHARMA" && Math.random() < 0.65 && /^[A-Z][a-z]/.test(masked)) {
    masked = masked.charAt(0).toLowerCase() + masked.slice(1);
  }

  // Subtle trailing punctuation drop for short casual replies
  if (personaId === "ROHAN_SHARMA" && Math.random() < 0.50 && /\.$/.test(masked) && !/\.\.$/.test(masked)) {
    masked = masked.slice(0, -1);
  }

  // Occasional gentle missing space/extra dot ellipsis for Kamla Devi
  if (personaId === "KAMLA_DEVI" && Math.random() < 0.20 && !masked.includes("...") && masked.endsWith(".")) {
    masked = masked.slice(0, -1) + "...";
  }

  // Clean up accidental double punctuation (e.g. "no.." from typo + period) except intentional "..."
  masked = masked.replace(/(?<!\.)\.\.(?!\.)/g, ".");

  // Restore protected tokens untouched
  return masked.replace(/__PROT_(\d+)__/g, (_, idx) => placeholders[Number(idx)] ?? "");
}
