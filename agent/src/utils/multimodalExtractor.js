/**
 * Multi-Modal Threat Extractor (2.A)
 * Parses pre-decoded QR payloads (e.g. `upi://pay?pa=...` deep links and URLs)
 * and OCR text strings produced upstream (e.g. by an image/QR/OCR step in n8n).
 * Note: Raw image-buffer decoding and OCR are performed upstream; this module
 * deterministically parses and normalizes the extracted text payloads.
 */

const KNOWN_UPI_HANDLES = new Set([
  "okaxis", "oksbi", "okhdfcbank", "okicici", "okpaytm",
  "sbi", "axisbank", "axis", "ybl", "paytm", "upi", "axl",
  "ibl", "apl", "hdfcbank", "hdfc", "icici", "kotak",
  "indus", "federal", "boi", "pnb", "cnrb", "barodampay",
  "freecharge", "airtel", "jio", "slice", "jupiteraxis",
  "yapl", "rapl", "ptaxis", "ptsbi", "pthdfcbank", "pticici",
  "waaxis", "wahdfcbank", "waicici", "wasbi", "ikwik",
  "postbank", "idbi", "unionbank", "fbl", "fam", "naviaxis", "yesbank"
]);

const EMAIL_DOMAIN_SUFFIXES = new Set([
  "gmail", "yahoo", "outlook", "hotmail", "rediffmail",
  "icloud", "proton", "protonmail", "live", "msn"
]);

const stripTrailingPunctuation = (str = "") => str.replace(/[.,;:!?)'"\]]+$/g, "");

const getSafeDomain = (urlStr = "") => {
  try {
    return new URL(urlStr).hostname.replace(/^www\./i, "").toLowerCase();
  } catch {
    const match = urlStr.match(/^(?:https?:\/\/)?(?:www\.)?([^\s\/?#]+)/i);
    return match ? match[1].toLowerCase() : "";
  }
};

/**
 * Parses UPI parameters from a standard `upi://pay?...` deep link
 * @param {string} upiUri - e.g. "upi://pay?pa=scammer@okhdfcbank&pn=Fraudster&mc=0000"
 */
export function parseUpiUri(upiUri) {
  if (!upiUri || typeof upiUri !== "string" || !/^upi:\/\/pay/i.test(upiUri.trim())) return null;
  const cleanedUri = stripTrailingPunctuation(upiUri.trim());

  try {
    const url = new URL(cleanedUri);
    const pa = url.searchParams.get("pa"); // Payee address (UPI ID)
    const pn = url.searchParams.get("pn"); // Payee name
    const am = url.searchParams.get("am"); // Amount requested
    const mc = url.searchParams.get("mc"); // Merchant code

    return {
      rawUri: cleanedUri,
      upiId: pa ? pa.trim().toLowerCase() : null,
      payeeName: pn,
      requestedAmount: am,
      merchantCode: mc
    };
  } catch {
    const paMatch = cleanedUri.match(/[?&]pa=([^&]+)/i);
    const pnMatch = cleanedUri.match(/[?&]pn=([^&]+)/i);
    const amMatch = cleanedUri.match(/[?&]am=([^&]+)/i);
    const mcMatch = cleanedUri.match(/[?&]mc=([^&]+)/i);
    return {
      rawUri: cleanedUri,
      upiId: paMatch ? decodeURIComponent(paMatch[1]).trim().toLowerCase() : null,
      payeeName: pnMatch ? decodeURIComponent(pnMatch[1]) : null,
      requestedAmount: amMatch ? decodeURIComponent(amMatch[1]) : null,
      merchantCode: mcMatch ? decodeURIComponent(mcMatch[1]) : null
    };
  }
}

/**
 * Extracts threat intel from OCR text or decoded QR payloads.
 * Returns normalized UPI entries (`{ id, confidence: 'high'|'low', source, metadata? }`).
 * @param {object} payload - { textOCR?: string, qrPayload?: string, imageUrl?: string }
 */
export function extractMultiModalThreats(payload = {}) {
  const extracted = {
    upiIds: [],
    phishingUrls: [],
    rawQrs: []
  };

  const addUpi = (rawId, confidence, source, metadata) => {
    const id = (rawId || "").trim().toLowerCase();
    if (!id || !id.includes("@")) return;
    const handle = id.split("@")[1]?.toLowerCase() || "";
    if (EMAIL_DOMAIN_SUFFIXES.has(handle)) return;
    const existing = extracted.upiIds.find(u => u.id === id);
    if (!existing) {
      const entry = { id, upiId: id, confidence, source };
      if (metadata) entry.metadata = metadata;
      extracted.upiIds.push(entry);
    } else if (existing.confidence === "low" && confidence === "high") {
      existing.confidence = "high";
      existing.source = source;
      if (metadata) existing.metadata = metadata;
    }
  };

  const addUrl = (rawUrl, source) => {
    const url = stripTrailingPunctuation((rawUrl || "").trim());
    if (!/^https?:\/\//i.test(url)) return;
    if (!extracted.phishingUrls.some(u => u.url.toLowerCase() === url.toLowerCase())) {
      extracted.phishingUrls.push({
        url,
        domain: getSafeDomain(url),
        description: source === "QR_CODE_DECODE" ? "Extracted from QR Code" : "Extracted from OCR text",
        source
      });
    }
  };

  // 1. Process QR Payload if present
  if (typeof payload.qrPayload === "string" && payload.qrPayload.trim()) {
    const qrText = payload.qrPayload.trim();
    extracted.rawQrs.push(qrText);

    if (/^upi:\/\/pay/i.test(qrText)) {
      const upiData = parseUpiUri(qrText);
      if (upiData && upiData.upiId) {
        addUpi(upiData.upiId, "high", "QR_CODE_DECODE", upiData);
      }
    } else if (/^https?:\/\//i.test(qrText)) {
      addUrl(qrText, "QR_CODE_DECODE");
    }
  }

  // 2. Process OCR text if available
  if (typeof payload.textOCR === "string" && payload.textOCR.trim()) {
    // Extract embedded UPI deep-links if present in OCR
    const upiLinks = payload.textOCR.match(/upi:\/\/pay[^\s"'<>]+/gi) || [];
    for (const uri of upiLinks) {
      const parsed = parseUpiUri(uri);
      if (parsed?.upiId) {
        addUpi(parsed.upiId, "high", "IMAGE_OCR_URI", parsed);
      }
    }

    // Check for raw UPI VPAs in OCR (skip obvious email addresses like name@gmail.com)
    const upiRegex = /[a-zA-Z0-9.\-_]{2,256}@([a-zA-Z]{2,64})(?![a-zA-Z0-9.\-]*\.[a-zA-Z]{2,})/g;
    let match;
    while ((match = upiRegex.exec(payload.textOCR)) !== null) {
      const handle = match[1].toLowerCase();
      const confidence = KNOWN_UPI_HANDLES.has(handle) ? "high" : "low";
      addUpi(match[0], confidence, "IMAGE_OCR");
    }

    // Extract phishing URLs from OCR text
    const urlMatches = payload.textOCR.match(/https?:\/\/[^\s"'<>]+/gi) || [];
    for (const rawUrl of urlMatches) {
      addUrl(rawUrl, "IMAGE_OCR");
    }
  }

  return extracted;
}
