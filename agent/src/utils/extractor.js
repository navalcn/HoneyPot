// Direct extraction caller using Groq (super fast JSON mode) with timeout & 429 retry
async function callExtractor(messages, retries = 3) {
  const groqKey = process.env.GROQ_API_KEY;
  if (!groqKey) return "{}";

  const modelToUse = process.env.GROQ_EXTRACT_MODEL || "openai/gpt-oss-20b";

  for (let attempt = 0; attempt < retries; attempt++) {
    try {
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        signal: AbortSignal.timeout(10000),
        headers: {
          "Authorization": `Bearer ${groqKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model: modelToUse,
          messages,
          temperature: 0.1,
          response_format: { type: "json_object" }
        })
      });

      if (res.status === 429 && attempt < retries - 1) {
        const backoff = 1500 + attempt * 1000;
        console.warn(`[Extractor Groq 429] Retrying in ${backoff}ms...`);
        await new Promise(r => setTimeout(r, backoff));
        continue;
      }

      if (!res.ok) {
        const errText = await res.text();
        console.warn(`[Extractor Groq HTTP ${res.status}]: ${errText.slice(0, 200)}`);
        return "{}";
      }

      const data = await res.json();
      if (data.choices && data.choices.length > 0) {
        return data.choices[0].message?.content || "{}";
      }
      return "{}";
    } catch (e) {
      console.warn(`[Extractor Attempt ${attempt + 1}/${retries} failed]:`, e.message);
      if (attempt === retries - 1) return "{}";
    }
  }

  return "{}";
}


/**
 * Extracts financial details (UPI IDs, Bank accounts, cards) via LLM
 */
async function extractFinancialDetails(transcript) {
  try {
    const raw = await callExtractor([
      {
        role: "system",
        content: `You are a cybersecurity threat analyst. Analyze the conversation transcript and extract financial identifiers: UPI IDs, bank accounts (accountNumber, ifsc, bankName), and credit/debit card numbers.
Respond ONLY with a valid raw JSON object matching this structure:
{"upiIds": ["string"], "bankAccounts": [{"accountNumber": "string", "ifsc": "string", "bankName": "string"}], "cards": ["string"]}
Do not add markdown code blocks.`
      },
      {
        role: "user",
        content: `Conversation Transcript:\n${transcript}`
      }
    ]);

    const match = raw.match(/\{[\s\S]*\}/);
    if (match) {
      const parsed = JSON.parse(match[0]);
      return {
        upiIds: Array.isArray(parsed.upiIds) ? parsed.upiIds : [],
        bankAccounts: Array.isArray(parsed.bankAccounts) ? parsed.bankAccounts : [],
        cards: Array.isArray(parsed.cards) ? parsed.cards : []
      };
    }
    return { upiIds: [], bankAccounts: [], cards: [] };
  } catch (error) {
    console.error("Error extracting financial details:", error.message);
    return { upiIds: [], bankAccounts: [], cards: [] };
  }
}

/**
 * Extracts URLs/Links via LLM
 */
async function extractLinks(transcript) {
  try {
    const raw = await callExtractor([
      {
        role: "system",
        content: `You are a cybersecurity threat analyst. Analyze the conversation transcript and extract phishing URLs, links, or scam domains.
Respond ONLY with a valid raw JSON object:
{"links": [{"url": "string", "domain": "string", "description": "string"}]}
Do not add markdown code blocks.`
      },
      {
        role: "user",
        content: `Conversation Transcript:\n${transcript}`
      }
    ]);

    const match = raw.match(/\{[\s\S]*\}/);
    if (match) {
      const parsed = JSON.parse(match[0]);
      return {
        links: Array.isArray(parsed.links) ? parsed.links : []
      };
    }
    return { links: [] };
  } catch (error) {
    console.error("Error extracting links:", error.message);
    return { links: [] };
  }
}

/**
 * Extracts phone numbers/aliases/handles via LLM
 */
async function extractAttackerIdentifiers(transcript) {
  try {
    const raw = await callExtractor([
      {
        role: "system",
        content: `You are a cybersecurity threat analyst. Analyze the transcript and extract attacker identifiers: phone numbers, aliases/names, and social media handles (starting with @).
Respond ONLY with a valid raw JSON object:
{"phoneNumbers": ["string"], "aliases": ["string"], "handles": ["string"]}
Do not add markdown code blocks.`
      },
      {
        role: "user",
        content: `Conversation Transcript:\n${transcript}`
      }
    ]);


    const match = raw.match(/\{[\s\S]*\}/);
    if (match) {
      const parsed = JSON.parse(match[0]);
      return {
        phoneNumbers: Array.isArray(parsed.phoneNumbers) ? parsed.phoneNumbers : [],
        aliases: Array.isArray(parsed.aliases) ? parsed.aliases : [],
        handles: Array.isArray(parsed.handles) ? parsed.handles : []
      };
    }
    return { phoneNumbers: [], aliases: [], handles: [] };
  } catch (error) {
    console.error("Error extracting attacker identifiers:", error.message);
    return { phoneNumbers: [], aliases: [], handles: [] };
  }
}


/**
 * Helper to parse domains out of raw URLs
 */
const getDomain = (urlStr) => {
  try {
    if (!urlStr.startsWith("http://") && !urlStr.startsWith("https://")) {
      urlStr = "http://" + urlStr;
    }
    const url = new URL(urlStr);
    return url.hostname.replace("www.", "").toLowerCase();
  } catch (e) {
    const match = urlStr.match(/^(?:https?:\/\/)?(?:www\.)?([^\s\/]+)/);
    return match ? match[1].toLowerCase() : urlStr.toLowerCase();
  }
};

/**
 * Orchestrates parallel Mistral extraction and applies regex fallbacks/normalizations
 * @param {Array} turns Array of conversation turns { role, text }
 * @returns {Promise<Object>} Consolidated, normalized threat intelligence JSON record
 */
export const extractAllThreatIntel = async (turns) => {
  const transcriptText = turns
    .map(t => `${t.role === 'attacker' ? 'Attacker' : 'Kamla Devi'}: ${t.text}`)
    .join('\n');

  console.log("Running parallel threat intelligence extraction...");

  // 1. Run LLM extractions in parallel
  const [financials, linkData, identifiers] = await Promise.all([
    extractFinancialDetails(transcriptText),
    extractLinks(transcriptText),
    extractAttackerIdentifiers(transcriptText)
  ]);

  // Ensure default structures are safe
  // upiIds from LLM are plain strings — we classify them below
  const llmUpiStrings = (financials.upiIds || []).map(s => s.toLowerCase().trim());
  const bankAccounts = financials.bankAccounts || [];
  const cards = new Set(financials.cards || []);
  const links = linkData.links || [];
  const phoneNumbers = new Set(identifiers.phoneNumbers || []);
  const aliases = new Set(identifiers.aliases || []);
  const handles = new Set(identifiers.handles || []);

  // 2. Two-tier UPI regex (Issue 2 fix)
  const rawText = turns.map(t => t.text || '').join(' ');

  // Tier-1: known Indian UPI VPA suffixes — high confidence, not emails/URLs
  const UPI_HANDLES = "okaxis|oksbi|okhdfcbank|okicici|okpaytm|sbi|axisbank|axis|ybl|paytm|upi|axl|ibl|apl|hdfcbank|hdfc|icici|kotak|indus|federal|boi|pnb|cnrb|barodampay|freecharge|airtel|jio|slice|jupiteraxis|yapl|rapl|ptaxis|ptsbi|pthdfcbank|pticici|waaxis|wahdfcbank|waicici|wasbi|ikwik|postbank|idbi|unionbank|fbl|fam|naviaxis|yesbank";
  const HIGH_CONF_UPI_TEST_RE = new RegExp(`[a-zA-Z0-9.\\-_]{2,256}@(${UPI_HANDLES})$`, 'i');
  const HIGH_CONF_UPI_RE = new RegExp(`[a-zA-Z0-9.\\-_]{2,256}@(${UPI_HANDLES})(?=[\\s,"'\`).;!?]|$)`, 'gi');
  // Tier-2: loose pattern — catches anything@word that is NOT an email domain
  const EMAIL_DOMAIN_RE = /\.(com|org|net|in|edu|gov|io|co|biz|info|xyz|top|online|site|work|click)$/i;
  const LOW_CONF_UPI_RE = /[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}(?![a-zA-Z0-9.\-]*\.[a-zA-Z]{2,})/g;

  // Map keyed by normalised id; tier-1 wins over tier-2 for the same id
  const upiMap = new Map();

  // Seed with LLM results — classify by tier-1 test & skip obvious email addresses
  llmUpiStrings.forEach(id => {
    if (!id || !id.includes('@') || EMAIL_DOMAIN_RE.test(id)) return;
    const confidence = HIGH_CONF_UPI_TEST_RE.test(id) ? 'high' : 'low';
    upiMap.set(id, { id, confidence });
  });

  // Also parse any embedded upi://pay?pa=... deep-links
  const upiDeepLinks = rawText.match(/upi:\/\/pay[^\s"'<>]+/gi) || [];
  upiDeepLinks.forEach(rawUri => {
    const paMatch = rawUri.match(/[?&]pa=([^&\s"'<>.,;!?)]+)/i);
    if (paMatch) {
      const id = decodeURIComponent(paMatch[1]).trim().toLowerCase();
      if (id.includes('@') && !EMAIL_DOMAIN_RE.test(id)) {
        upiMap.set(id, { id, confidence: 'high' });
      }
    }
  });

  // Apply tier-1 regex against raw text
  const tier1Matches = rawText.match(HIGH_CONF_UPI_RE) || [];
  tier1Matches.forEach(match => {
    const id = match.trim().toLowerCase();
    upiMap.set(id, { id, confidence: 'high' });
  });

  // Apply tier-2 regex — only add entries not already captured at high confidence
  const tier2Matches = rawText.match(LOW_CONF_UPI_RE) || [];
  tier2Matches.forEach(match => {
    const id = match.trim().toLowerCase();
    if (!EMAIL_DOMAIN_RE.test(id) && !upiMap.has(id)) {
      upiMap.set(id, { id, confidence: 'low' });
    }
  });

  // Regex: URLs (strip trailing punctuation; keep links strictly HTTP(S))
  const stripTrailingPunct = (u) => u.replace(/[.,;:!?)'"\]]+$/g, '');
  const normalizedLinks = links
    .filter(l => l && typeof l.url === 'string' && /^https?:\/\//i.test(l.url.trim()))
    .map(l => {
      const cleanUrl = stripTrailingPunct(l.url.trim());
      const domain = (l.domain && typeof l.domain === 'string') ? l.domain.trim().toLowerCase() : getDomain(cleanUrl);
      return {
        url: cleanUrl,
        domain: domain || getDomain(cleanUrl),
        description: l.description || "Shared by attacker"
      };
    });

  const urlRegex = /https?:\/\/[^\s\/\?#]+\.[^\s\/\?#]+[^\s"'<>]*/gi;
  const urlMatches = rawText.match(urlRegex);
  if (urlMatches) {
    urlMatches.forEach(url => {
      const trimmedUrl = stripTrailingPunct(url.trim());
      const domain = getDomain(trimmedUrl);
      if (!normalizedLinks.some(l => l.url.toLowerCase() === trimmedUrl.toLowerCase())) {
        normalizedLinks.push({
          url: trimmedUrl,
          domain: domain,
          description: "Extracted via regex fallback"
        });
      }
    });
  }

  // Regex: Standalone Telegram Handles (e.g. @spammer_boss — NOT email/UPI domains like foo@okaxis)
  const handleRegex = /(?:^|[\s,(:;"'])@([a-zA-Z0-9_]{5,32})(?=$|[\s,):;."'!?\x5d])/g;
  let hMatch;
  while ((hMatch = handleRegex.exec(rawText)) !== null) {
    handles.add(`@${hMatch[1]}`);
  }
  // Remove any LLM-extracted handles that are actually UPI suffixes or email domains
  const cleanHandles = Array.from(handles).filter(h => {
    const bare = (h || '').trim().replace(/^@/, '').toLowerCase();
    return bare.length >= 5 && !new RegExp(`^(${UPI_HANDLES})$`, 'i').test(bare);
  });

  // Regex: Indian Phone Numbers (with digit boundaries so bank accounts/cards aren't sliced,
  // allowing optional separator like 98765-43210 or 98765 43210)
  const phoneRegex = /(?<!\d)(?:\+91[\-\s]?)?[6-9]\d{4}[\-\s]?\d{5}(?!\d)/g;
  const phoneMatches = rawText.match(phoneRegex);
  if (phoneMatches) {
    phoneMatches.forEach(match => {
      let clean = match.replace(/[\s\-]/g, '');
      if (!clean.startsWith('+91')) {
        if (clean.startsWith('91') && clean.length === 12) {
          clean = '+' + clean;
        } else {
          clean = '+91' + clean;
        }
      }
      phoneNumbers.add(clean);
    });
  }

  // Normalize LLM phone numbers too so +919876543210 and 9876543210 dedupe
  const normalizedPhones = Array.from(new Set(
    Array.from(phoneNumbers).map(p => {
      let clean = String(p || '').replace(/[\s\-]/g, '');
      if (/^[6-9]\d{9}$/.test(clean)) return '+91' + clean;
      if (/^91[6-9]\d{9}$/.test(clean)) return '+' + clean;
      return clean;
    }).filter(Boolean)
  ));

  // 3. Normalization and Deduplication
  return {
    financialDetails: {
      // Each entry: { id: string, confidence: 'high' | 'low' }
      upiIds: Array.from(upiMap.values()),
      bankAccounts: bankAccounts
        .filter(b => b && b.accountNumber)
        .map(b => ({
          accountNumber: String(b.accountNumber).trim(),
          ifsc: b.ifsc ? String(b.ifsc).trim().toUpperCase() : '',
          bankName: b.bankName ? String(b.bankName).trim() : ''
        })),
      cards: Array.from(cards).filter(Boolean).map(c => String(c).trim())
    },
    links: normalizedLinks,
    attackerIdentifiers: {
      phoneNumbers: normalizedPhones,
      aliases: Array.from(aliases).filter(Boolean).map(a => String(a).trim()),
      handles: cleanHandles
    }
  };
};
