/**
 * Threat Intelligence Enrichment Utility (2.C)
 *
 * Enriches extracted phishing URLs/domains:
 * 1. Checks URLs against URLhaus (Abuse.ch) API (optional URLHAUS_AUTH_KEY env var)
 * 2. Scores domains for suspicious TLDs, deep subdomains, and raw IPv4 hosts
 */

/**
 * Checks a URL against the URLhaus open database with a 5s timeout.
 * @param {string} targetUrl - URL to check
 * @returns {Promise<{isKnownMalicious: boolean, checked: boolean, status?: string, threat?: string, tags?: string[], urlStatus?: string, dateAdded?: string}>}
 */
export async function checkURLhaus(targetUrl) {
  try {
    const params = new URLSearchParams();
    params.append('url', targetUrl);

    const headers = { 'Accept': 'application/json' };
    if (process.env.URLHAUS_AUTH_KEY) {
      headers['Auth-Key'] = process.env.URLHAUS_AUTH_KEY;
    }

    const res = await fetch('https://urlhaus-api.abuse.ch/v1/url/', {
      method: 'POST',
      signal: AbortSignal.timeout(5000),
      body: params,
      headers
    });

    if (res.ok) {
      const data = await res.json();
      if (data.query_status === 'ok') {
        return {
          isKnownMalicious: true,
          checked: true,
          status: 'malicious',
          threat: data.threat || 'Malicious Phishing / Malware Host',
          tags: data.tags || [],
          urlStatus: data.url_status,
          dateAdded: data.date_added
        };
      }
      return {
        isKnownMalicious: false,
        checked: true,
        status: data.query_status || 'no_results'
      };
    }

    return {
      isKnownMalicious: false,
      checked: false,
      status: `http_${res.status}`
    };
  } catch (err) {
    console.warn(`[URLhaus Lookup Warning] Unable to check ${targetUrl}:`, err.message);
    return {
      isKnownMalicious: false,
      checked: false,
      status: 'unavailable'
    };
  }
}

const isValidIpv4 = (host) => {
  const parts = host.split('.');
  if (parts.length !== 4) return false;
  return parts.every(p => /^\d{1,3}$/.test(p) && Number(p) >= 0 && Number(p) <= 255);
};

/**
 * Heuristic inspection of domain suspiciousness
 */
export function inspectDomainHeuristics(domain = '') {
  const normalized = String(domain).trim().toLowerCase();
  const suspiciousTLDs = [
    '.tk', '.ml', '.ga', '.cf', '.gq', '.top', '.xyz',
    '.buzz', '.work', '.click', '.loan', '.biz', '.site',
    '.online', '.info', '.zip', '.mov', '.ru'
  ];
  const isSuspiciousTLD = suspiciousTLDs.some(tld => normalized.endsWith(tld));
  const hasMultipleSubdomains = !isValidIpv4(normalized) && normalized.split('.').length > 3;
  const hasIpAddress = isValidIpv4(normalized);

  return {
    suspiciousTLD: isSuspiciousTLD,
    deepSubdomainStructure: hasMultipleSubdomains,
    rawIpHost: hasIpAddress,
    riskScore: (isSuspiciousTLD ? 4 : 0) + (hasMultipleSubdomains ? 2 : 0) + (hasIpAddress ? 4 : 0)
  };
}

/**
 * Master enrichment function for an extracted threat intelligence payload.
 * Supports both `threatIntel.links` (standard schema) and `threatIntel.phishingUrls`.
 * @param {object} threatIntel - Extracted IOCs
 */
export async function enrichThreatIntelligence(threatIntel) {
  if (!threatIntel) return threatIntel;

  const enrichedIntel = { ...threatIntel, enrichment: { urlReputations: [] } };

  // Collect URLs from both `links` and legacy `phishingUrls`
  const urlItems = [
    ...(Array.isArray(threatIntel.links) ? threatIntel.links : []),
    ...(Array.isArray(threatIntel.phishingUrls) ? threatIntel.phishingUrls : [])
  ];

  const seenUrls = new Set();
  const uniqueUrls = [];
  for (const item of urlItems) {
    const rawUrl = typeof item === 'string' ? item : item?.url;
    if (!rawUrl || typeof rawUrl !== 'string') continue;
    const cleaned = rawUrl.trim();
    if (!/^https?:\/\//i.test(cleaned)) continue;
    const key = cleaned.toLowerCase();
    if (seenUrls.has(key)) continue;
    seenUrls.add(key);
    uniqueUrls.push(cleaned);
  }

  for (const url of uniqueUrls) {
    try {
      const parsed = new URL(url);
      const domainHeuristics = inspectDomainHeuristics(parsed.hostname);
      const urlhausData = await checkURLhaus(url);

      enrichedIntel.enrichment.urlReputations.push({
        url,
        domain: parsed.hostname.toLowerCase(),
        urlhaus: urlhausData,
        heuristics: domainHeuristics,
        isHighRisk: Boolean(urlhausData.isKnownMalicious || domainHeuristics.riskScore >= 4),
        checkedAt: new Date().toISOString()
      });
    } catch {
      // invalid URL format, skip
    }
  }

  return enrichedIntel;
}
