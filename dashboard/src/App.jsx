import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import KnownContactsPanel from './KnownContactsPanel.jsx';

const PERSONA_LABELS = {
  KAMLA_DEVI: 'Kamla Devi',
  ROHAN_SHARMA: 'Rohan Sharma',
  RAJESH_UNCLE: 'Rajesh Uncle'
};

const PERSONA_COLORS = {
  ROHAN_SHARMA: '#3b82f6',
  RAJESH_UNCLE: '#10b981',
  KAMLA_DEVI: '#f59e0b'
};

// Restrict external links to http/https only (prevents javascript: XSS)
function getSafeHttpUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

// Defang phishing URLs so analysts don't accidentally click live threats
function defangUrl(rawUrl = '') {
  return String(rawUrl)
    .replace(/^https:\/\//i, 'hxxps://')
    .replace(/^http:\/\//i, 'hxxp://')
    .replace(/\./g, '[.]');
}

function getPersonaBadgeColor(personaId) {
  return PERSONA_COLORS[personaId] || '#f59e0b';
}

function getEnrichmentBadge(rep) {
  if (!rep) {
    return {
      text: 'Enrichment Pending',
      bg: 'rgba(156,163,175,0.14)',
      color: '#9ca3af',
      border: 'rgba(156,163,175,0.28)'
    };
  }
  if (rep.urlhaus?.isKnownMalicious) {
    return {
      text: `URLhaus MALICIOUS${rep.urlhaus.threat ? `: ${rep.urlhaus.threat}` : ''}`,
      bg: 'rgba(239,68,68,0.18)',
      color: '#ef4444',
      border: 'rgba(239,68,68,0.35)'
    };
  }
  const score = rep.heuristics?.riskScore ?? 0;
  if (rep.isHighRisk || score >= 4) {
    return {
      text: `High Risk (Heuristic ${score}/10${rep.heuristics?.suspiciousTLD ? ', suspicious TLD' : ''})`,
      bg: 'rgba(245,158,11,0.16)',
      color: '#f59e0b',
      border: 'rgba(245,158,11,0.35)'
    };
  }
  if (rep.urlhaus?.checked) {
    return {
      text: `URLhaus Clean (Heuristic ${score}/10)`,
      bg: 'rgba(16,185,129,0.14)',
      color: '#10b981',
      border: 'rgba(16,185,129,0.3)'
    };
  }
  return {
    text: `URLhaus ${rep.urlhaus?.status || 'Unavailable'} (Heuristic ${score}/10)`,
    bg: 'rgba(59,130,246,0.14)',
    color: '#60a5fa',
    border: 'rgba(59,130,246,0.3)'
  };
}

export default function App() {
  const [activeTab, setActiveTab] = useState('threats'); // 'threats' | 'contacts'
  const [alerts, setAlerts] = useState([]);
  const [selectedSenderId, setSelectedSenderId] = useState(null);
  const [selectedChatId, setSelectedChatId] = useState(null);
  const [conversation, setConversation] = useState(null);
  const [loadingAlerts, setLoadingAlerts] = useState(true);
  const [loadingChat, setLoadingChat] = useState(false);
  const [togglingBlock, setTogglingBlock] = useState(false);
  const [errorBanner, setErrorBanner] = useState(null);
  const [copiedKey, setCopiedKey] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'active' | 'blocked'
  const [confirmOpenUrl, setConfirmOpenUrl] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);

  const chatAbortRef = useRef(null);

  // Derive selected attacker cleanly from latest alerts array
  const selectedAttacker = useMemo(() => {
    if (!selectedSenderId) return null;
    return alerts.find(a => a.senderId === selectedSenderId) || null;
  }, [alerts, selectedSenderId]);

  // Filter alerts for sidebar search + status pills
  const filteredAlerts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return alerts.filter(a => {
      if (statusFilter === 'blocked' && !a.isBlocked) return false;
      if (statusFilter === 'active' && a.isBlocked) return false;
      if (!q) return true;
      const upis = (a.financialDetails?.upiIds || []).map(u => String(u?.id ?? u ?? '')).join(' ');
      const links = (a.links || []).map(l => `${l.url || ''} ${l.domain || ''}`).join(' ');
      const phones = (a.attackerIdentifiers?.phoneNumbers || []).join(' ');
      const handles = (a.attackerIdentifiers?.handles || []).join(' ');
      const haystack = `${a.senderName || ''} ${a.senderId || ''} ${a.scamCategory || ''} ${upis} ${links} ${phones} ${handles}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [alerts, searchQuery, statusFilter]);

  const blockedCount = useMemo(() => alerts.filter(a => a.isBlocked).length, [alerts]);

  // Fetch alerts from backend
  const fetchAlerts = useCallback(async (showLoading = false) => {
    if (showLoading) setLoadingAlerts(true);
    try {
      const response = await fetch('/api/honeypot/alerts?limit=200');
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const data = await response.json();
      setAlerts(Array.isArray(data) ? data : []);
      setErrorBanner(null);
      setLastUpdated(new Date().toISOString());
      setSelectedSenderId(prev => {
        if (!prev && Array.isArray(data) && data.length > 0) return data[0].senderId;
        if (prev && Array.isArray(data) && data.some(a => a.senderId === prev)) return prev;
        return Array.isArray(data) && data.length > 0 ? data[0].senderId : null;
      });
    } catch (error) {
      console.error('Error fetching alerts:', error);
      setErrorBanner(`Failed to load threat alerts (${error.message}). Is the backend running on port 3000?`);
    } finally {
      if (showLoading) setLoadingAlerts(false);
    }
  }, []);

  // Fetch conversation transcript by chatId with AbortController to avoid stale races
  const fetchConversation = useCallback(async (chatId, showSpinner = true) => {
    if (!chatId) {
      setConversation(null);
      return;
    }
    if (chatAbortRef.current) {
      chatAbortRef.current.abort();
    }
    const controller = new AbortController();
    chatAbortRef.current = controller;

    if (showSpinner) setLoadingChat(true);
    try {
      const response = await fetch(`/api/honeypot/conversations/${encodeURIComponent(chatId)}`, {
        signal: controller.signal
      });
      if (!response.ok) {
        if (response.status === 404) {
          setConversation(null);
          return;
        }
        throw new Error(`HTTP ${response.status}`);
      }
      const data = await response.json();
      setConversation(data);
    } catch (error) {
      if (error.name === 'AbortError') return;
      console.error('Error fetching conversation:', error);
      setErrorBanner(`Failed to load transcript for ${chatId} (${error.message}).`);
    } finally {
      if (chatAbortRef.current === controller) {
        setLoadingChat(false);
      }
    }
  }, []);

  // Initial load + 10-second polling (without transcript loading flicker)
  useEffect(() => {
    fetchAlerts(true);
    const interval = setInterval(() => fetchAlerts(false), 10000);
    return () => {
      clearInterval(interval);
      if (chatAbortRef.current) chatAbortRef.current.abort();
    };
  }, [fetchAlerts]);

  // Select latest associated chat whenever the selected attacker ID changes
  const associatedChatsKey = (selectedAttacker?.associatedChats || []).join('|');
  useEffect(() => {
    const chats = selectedAttacker?.associatedChats || [];
    if (chats.length === 0) {
      setSelectedChatId(null);
      setConversation(null);
      return;
    }
    setSelectedChatId(prev => {
      if (prev && chats.includes(prev)) return prev;
      return chats[chats.length - 1]; // Default to most recent chat
    });
  }, [selectedSenderId, associatedChatsKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Fetch transcript only when selectedChatId actually changes
  useEffect(() => {
    if (selectedChatId) {
      fetchConversation(selectedChatId, true);
    } else {
      setConversation(null);
    }
  }, [selectedChatId, fetchConversation]);

  // Silently keep the currently open transcript fresh on poll
  useEffect(() => {
    if (!selectedChatId || !lastUpdated) return;
    fetchConversation(selectedChatId, false);
  }, [lastUpdated]); // eslint-disable-line react-hooks/exhaustive-deps

  // Manual block/unblock action
  const handleToggleBlock = async (senderId, currentBlocked) => {
    setTogglingBlock(true);
    setErrorBanner(null);
    try {
      const response = await fetch('/api/honeypot/block-toggle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ senderId, block: !currentBlocked })
      });
      const resData = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(resData.error || `HTTP ${response.status}`);
      }
      setAlerts(prev => prev.map(a =>
        a.senderId === senderId
          ? { ...a, isBlocked: resData.isBlocked, blockedAttemptsCount: resData.blockedAttemptsCount, blockReason: resData.blockReason }
          : a
      ));
    } catch (err) {
      console.error('Error toggling block state:', err);
      setErrorBanner(`Failed to update block status: ${err.message}`);
    } finally {
      setTogglingBlock(false);
    }
  };

  // Copy text helper
  const handleCopy = async (value, key) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(prev => (prev === key ? null : prev)), 1500);
    } catch {
      setErrorBanner('Clipboard copy failed in this browser context.');
    }
  };

  // Export selected profile IOCs (or all profiles) as JSON
  const handleExportJson = (scope = 'selected') => {
    const payload = scope === 'all'
      ? { exportedAt: new Date().toISOString(), count: alerts.length, profiles: alerts }
      : {
          exportedAt: new Date().toISOString(),
          profile: selectedAttacker,
          conversation: conversation
            ? {
                chatId: conversation.chatId,
                activePersona: conversation.activePersona,
                scamCategory: conversation.scamCategory,
                stallingStage: conversation.stallingStage,
                turnScores: conversation.turnScores,
                threatEnrichment: conversation.threatEnrichment
              }
            : null
        };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = scope === 'all'
      ? 'honeypot_all_iocs.json'
      : `honeypot_ioc_${(selectedAttacker?.senderId || 'profile').replace(/[^a-zA-Z0-9_-]/g, '_')}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Lookup real enrichment entry for a URL across profile and conversation
  const enrichmentByUrl = useMemo(() => {
    const map = new Map();
    const sources = [
      ...(conversation?.threatEnrichment?.urlReputations || []),
      ...(selectedAttacker?.threatEnrichment?.urlReputations || [])
    ];
    for (const rep of sources) {
      if (rep?.url) map.set(rep.url.toLowerCase(), rep);
    }
    return map;
  }, [conversation, selectedAttacker]);

  // Format date helper
  const formatDate = (isoString) => {
    if (!isoString) return '';
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + ' - ' + date.toLocaleDateString();
  };

  const formatConfidence = (val) => {
    const num = Number(val);
    if (!Number.isFinite(num)) return 'N/A';
    return `${Math.round(num * 100)}%`;
  };

  const activePersonaDisplay = conversation?.activePersona || selectedAttacker?.activePersona || 'KAMLA_DEVI';
  const activeCategoryDisplay = conversation?.scamCategory || selectedAttacker?.scamCategory || 'general_fraud';

  return (
    <div className="console-container">

      {/* 1. Sidebar Panel: Alerts Feed */}
      <aside className="sidebar">
        <div className="sidebar-header">
          <h1>
            <span className="security-dot-active"></span>
            HONEYPOT CONSOLE
          </h1>
          <p>Autonomous Threat Intelligence</p>
        </div>

        {/* Tab Switcher */}
        <div className="sidebar-tabs">
          <button
            type="button"
            id="tab-threats"
            onClick={() => setActiveTab('threats')}
            className={`tab-btn ${activeTab === 'threats' ? 'active-red' : ''}`}
          >
            THREATS ({alerts.length})
          </button>
          <button
            type="button"
            id="tab-contacts"
            onClick={() => setActiveTab('contacts')}
            className={`tab-btn ${activeTab === 'contacts' ? 'active-green' : ''}`}
          >
            CONTACTS
          </button>
        </div>

        {/* Quick Summary & Search Controls (Threats tab) */}
        {activeTab === 'threats' && (
          <div className="sidebar-controls">
            <div className="metrics-row" style={{ gap: '8px', marginBottom: '10px' }}>
              <div className="metric-box" style={{ padding: '10px' }}>
                <div className="metric-value info" style={{ fontSize: '18px' }}>{alerts.length - blockedCount}</div>
                <div className="metric-label">Active</div>
              </div>
              <div className="metric-box" style={{ padding: '10px' }}>
                <div className="metric-value danger" style={{ fontSize: '18px' }}>{blockedCount}</div>
                <div className="metric-label">Blocked</div>
              </div>
            </div>
            <input
              id="search-threats"
              type="search"
              placeholder="Search name, ID, UPI, URL..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="sidebar-search"
            />
            <div className="filter-pills">
              {['all', 'active', 'blocked'].map((f) => (
                <button
                  key={f}
                  type="button"
                  id={`filter-${f}`}
                  className={`filter-pill ${statusFilter === f ? 'active' : ''}`}
                  onClick={() => setStatusFilter(f)}
                >
                  {f.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="alerts-list" style={{ display: activeTab === 'threats' ? 'block' : 'none' }}>
          {loadingAlerts && alerts.length === 0 ? (
            <div className="empty-placeholder">Loading threats...</div>
          ) : filteredAlerts.length === 0 ? (
            <div className="empty-placeholder">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
              </svg>
              {alerts.length === 0 ? 'No Scammers Flagged Yet' : 'No matching profiles found'}
            </div>
          ) : (
            filteredAlerts.map((attacker) => (
              <div
                key={attacker._id || attacker.senderId}
                className={`threat-card scam ${selectedSenderId === attacker.senderId ? 'active' : ''}`}
                onClick={() => setSelectedSenderId(attacker.senderId)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setSelectedSenderId(attacker.senderId); }}
              >
                <div className="threat-card-header">
                  <div className="threat-name">{attacker.senderName || 'Anonymous Scammer'}</div>
                  <div style={{ display: 'flex', gap: '4px' }}>
                    <div className="threat-badge scam">Scam</div>
                    {attacker.isBlocked && (
                      <div className="threat-badge" style={{ background: '#ef4444', color: '#fff' }}>Blocked</div>
                    )}
                  </div>
                </div>
                <div className="threat-meta">
                  <span>ID: {attacker.senderId}</span>
                  {attacker.financialDetails?.upiIds?.length > 0 && (
                    <span style={{ color: 'var(--color-accent-red)' }}>
                      UPI: {attacker.financialDetails.upiIds[0]?.id ?? attacker.financialDetails.upiIds[0]}
                    </span>
                  )}
                  {attacker.links?.length > 0 && (
                    <span style={{ color: 'var(--color-accent-blue)' }}>
                      Link: {attacker.links[0].domain}
                    </span>
                  )}
                </div>
                <div className="threat-time">{formatDate(attacker.updatedAt || attacker.createdAt)}</div>
              </div>
            ))
          )}
        </div>

        {/* Contacts Tab Sidebar Note */}
        {activeTab === 'contacts' && (
          <div style={{ padding: '0 16px 16px' }}>
            <div style={{ fontSize: '12px', color: 'var(--color-text-muted)', padding: '10px 0 8px', lineHeight: '1.5' }}>
              Whitelisted contacts bypass the honeypot pipeline entirely. Adding a previously blocked sender ID automatically unblocks them.
            </div>
          </div>
        )}
      </aside>

      {/* 2. Main Dashboard & Workspace Section */}
      <main className="main-dashboard">

        {/* Top Header Bar */}
        <header className="console-bar">
          <h2>
            {activeTab === 'contacts' ? 'KNOWN CONTACTS & WHITELIST MANAGER' : 'SYSTEM LOGS & EXTRACTED THREAT INTEL'}
          </h2>
          <div className="header-actions">
            {activeTab === 'threats' && (
              <>
                <button
                  type="button"
                  id="btn-refresh"
                  className="console-btn"
                  onClick={() => {
                    fetchAlerts(false);
                    if (selectedChatId) fetchConversation(selectedChatId, false);
                  }}
                >
                  Refresh
                </button>
                <button
                  type="button"
                  id="btn-export-all"
                  className="console-btn"
                  disabled={alerts.length === 0}
                  onClick={() => handleExportJson('all')}
                >
                  Export All JSON
                </button>
              </>
            )}
            <div className="console-status" style={{ backgroundColor: 'var(--bg-tertiary)', color: 'var(--color-text-muted)' }}>
              STATUS: ACTIVE MONITORING ({alerts.length} Flagged)
            </div>
          </div>
        </header>

        {/* Global Error Banner */}
        {errorBanner && (
          <div className="error-banner" role="alert">
            <span>{errorBanner}</span>
            <button type="button" onClick={() => setErrorBanner(null)} className="error-banner-close">✕</button>
          </div>
        )}

        {activeTab === 'contacts' ? (
          <div style={{ padding: '24px', overflowY: 'auto', height: '100%' }}>
            <KnownContactsPanel />
          </div>
        ) : !selectedAttacker ? (
          <div className="empty-placeholder">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
              <line x1="9" y1="3" x2="9" y2="21" />
            </svg>
            <p>Select a flagged scammer profile from the feed to inspect threat metadata and dialogue records.</p>
          </div>
        ) : (
          <div className="dashboard-workspace">

            {/* Intel Panel: Lists artifacts */}
            <div className="intel-panel">

              <div>
                <h3 className="panel-section-title">Attacker Classification & Firewall Status</h3>
                <div className="intel-card" style={{ borderLeft: selectedAttacker.isBlocked ? '4px solid #ef4444' : '4px solid #f59e0b' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                    <div className="card-title" style={{ marginBottom: 0, color: selectedAttacker.isBlocked ? 'var(--color-accent-red)' : '#f59e0b' }}>
                      {selectedAttacker.isBlocked ? 'SCAMMER BLOCKED' : 'SCAM DETECTED • ACTIVE ENGAGEMENT'}
                    </div>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button
                        type="button"
                        id="btn-export-selected"
                        className="console-btn"
                        onClick={() => handleExportJson('selected')}
                      >
                        Export IOCs
                      </button>
                      <button
                        type="button"
                        id="btn-toggle-block"
                        disabled={togglingBlock}
                        onClick={() => handleToggleBlock(selectedAttacker.senderId, selectedAttacker.isBlocked)}
                        style={{
                          padding: '6px 12px',
                          fontSize: '12px',
                          fontWeight: 600,
                          borderRadius: '6px',
                          cursor: togglingBlock ? 'not-allowed' : 'pointer',
                          border: 'none',
                          opacity: togglingBlock ? 0.65 : 1,
                          background: selectedAttacker.isBlocked ? '#22c55e' : '#ef4444',
                          color: '#fff',
                          boxShadow: '0 2px 4px rgba(0,0,0,0.2)'
                        }}
                      >
                        {togglingBlock
                          ? 'Updating...'
                          : (selectedAttacker.isBlocked ? 'Unblock Sender' : 'Enforce Immediate Block')}
                      </button>
                    </div>
                  </div>
                  <p style={{ fontSize: '14px', lineHeight: '1.5', color: 'var(--color-text-main)', marginTop: '10px' }}>
                    {selectedAttacker.classificationReasoning || 'Threat classified as active financial scamming attempt.'}
                  </p>
                  <div style={{ marginTop: '14px', display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                    <div className="console-status" style={{ backgroundColor: 'var(--color-accent-red-glow)', color: 'var(--color-accent-red)', border: '1px solid rgba(239, 68, 68, 0.2)' }}>
                      Confidence: {formatConfidence(selectedAttacker.confidence)}
                    </div>
                    <div className="console-status" style={{ backgroundColor: 'var(--bg-tertiary)', color: 'var(--color-text-muted)' }}>
                      Category: {activeCategoryDisplay}
                    </div>
                    <div className="console-status" style={{ backgroundColor: 'var(--bg-tertiary)', color: 'var(--color-text-muted)' }}>
                      Sender ID: {selectedAttacker.senderId}
                    </div>
                    {conversation?.stallingStage && (
                      <div className="console-status" style={{ backgroundColor: 'var(--color-accent-blue-glow)', color: '#60a5fa', border: '1px solid rgba(59,130,246,0.25)' }}>
                        Stage: {conversation.stallingStage}/5
                      </div>
                    )}
                    {selectedAttacker.isBlocked && (
                      <div className="console-status" style={{ backgroundColor: 'rgba(239, 68, 68, 0.15)', color: '#ef4444', border: '1px solid rgba(239,68,68,0.3)', fontWeight: 600 }}>
                        Firewall: {selectedAttacker.blockedAttemptsCount || 0} Inbound Msg Dropped
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Per-turn Scam Score Trajectory */}
              {Array.isArray(conversation?.turnScores) && conversation.turnScores.length > 0 && (
                <div>
                  <h3 className="panel-section-title">Per-Turn Scam Score Trajectory</h3>
                  <div className="intel-card">
                    <div className="score-trajectory">
                      {conversation.turnScores.map((ts, idx) => {
                        const pct = Math.min(100, Math.max(4, (Number(ts.score) || 0) * 10));
                        const color = ts.score >= 7 ? '#ef4444' : (ts.score >= 3 ? '#f59e0b' : '#10b981');
                        return (
                          <div key={idx} className="score-bar-row" title={ts.reasoning || ''}>
                            <span className="score-bar-label">T{ts.turnNumber}</span>
                            <div className="score-bar-track">
                              <div className="score-bar-fill" style={{ width: `${pct}%`, background: color }} />
                            </div>
                            <span className="score-bar-value" style={{ color }}>{ts.score}/10</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              <div>
                <h3 className="panel-section-title">Flagged Financial Targets</h3>
                <div className="intel-card">

                  {/* UPI IDs */}
                  <div style={{ marginBottom: '16px' }}>
                    <div className="card-title" style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>UPI IDs</div>
                    {selectedAttacker.financialDetails?.upiIds?.length > 0 ? (
                      selectedAttacker.financialDetails.upiIds.map((upi, i) => {
                        const upiId = upi?.id ?? upi;
                        const isHigh = upi?.confidence === 'high';
                        const copyKey = `upi-${i}`;
                        return (
                          <div key={i} className="threat-tag danger">
                            <span>{upiId}</span>
                            <span style={{
                              fontSize: '10px',
                              padding: '1px 5px',
                              borderRadius: '4px',
                              background: isHigh ? 'rgba(34,197,94,0.15)' : 'rgba(251,191,36,0.15)',
                              color: isHigh ? '#22c55e' : '#fbbf24',
                              fontWeight: 600
                            }}>
                              {isHigh ? 'verified' : 'possible'}
                            </span>
                            <button
                              type="button"
                              className="copy-mini-btn"
                              onClick={() => handleCopy(String(upiId), copyKey)}
                              title="Copy UPI ID"
                            >
                              {copiedKey === copyKey ? 'Copied' : 'Copy'}
                            </button>
                          </div>
                        );
                      })
                    ) : (
                      <p style={{ fontSize: '13px', color: 'var(--color-text-dark)' }}>No UPI IDs captured.</p>
                    )}
                  </div>

                  {/* Bank Accounts */}
                  <div style={{ marginBottom: '16px' }}>
                    <div className="card-title" style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>Bank Accounts</div>
                    {selectedAttacker.financialDetails?.bankAccounts?.length > 0 ? (
                      selectedAttacker.financialDetails.bankAccounts.map((acc, i) => (
                        <div key={i} className="threat-tag info" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '2px' }}>
                          <span style={{ fontWeight: '600' }}>Acc: {acc.accountNumber}</span>
                          <span style={{ fontSize: '10px', color: 'var(--color-text-muted)' }}>IFSC: {acc.ifsc || 'N/A'} | Bank: {acc.bankName || 'N/A'}</span>
                        </div>
                      ))
                    ) : (
                      <p style={{ fontSize: '13px', color: 'var(--color-text-dark)' }}>No bank accounts captured.</p>
                    )}
                  </div>

                  {/* Cards */}
                  <div>
                    <div className="card-title" style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>Cards</div>
                    {selectedAttacker.financialDetails?.cards?.length > 0 ? (
                      selectedAttacker.financialDetails.cards.map((card, i) => (
                        <div key={i} className="threat-tag danger">{card}</div>
                      ))
                    ) : (
                      <p style={{ fontSize: '13px', color: 'var(--color-text-dark)' }}>No card details captured.</p>
                    )}
                  </div>

                </div>
              </div>

              <div>
                <h3 className="panel-section-title">Flagged Domains & Threat Enrichment</h3>
                <div className="intel-card">
                  {selectedAttacker.links?.length > 0 ? (
                    selectedAttacker.links.map((link, i) => {
                      const safeHref = getSafeHttpUrl(link.url);
                      const rep = link.url ? enrichmentByUrl.get(link.url.toLowerCase()) : null;
                      const badge = getEnrichmentBadge(rep);
                      const copyKey = `link-${i}`;
                      return (
                        <div key={i} className="link-item" style={{ flexDirection: 'column', alignItems: 'stretch', gap: '6px' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <span className="defanged-url" title={link.description || ''}>{defangUrl(link.url)}</span>
                            <span className="link-domain">{link.domain || 'unknown'}</span>
                          </div>
                          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                            <span style={{
                              fontSize: '10px',
                              background: badge.bg,
                              color: badge.color,
                              border: `1px solid ${badge.border}`,
                              padding: '2px 7px',
                              borderRadius: '4px',
                              fontWeight: 600
                            }}>
                              {badge.text}
                            </span>
                            <button
                              type="button"
                              className="copy-mini-btn"
                              onClick={() => handleCopy(link.url, copyKey)}
                            >
                              {copiedKey === copyKey ? 'Copied' : 'Copy Raw'}
                            </button>
                            {safeHref && confirmOpenUrl !== safeHref && (
                              <button
                                type="button"
                                className="copy-mini-btn danger-outline"
                                onClick={() => setConfirmOpenUrl(safeHref)}
                              >
                                Open (Unsafe)
                              </button>
                            )}
                            {safeHref && confirmOpenUrl === safeHref && (
                              <span style={{ display: 'inline-flex', gap: '6px', alignItems: 'center' }}>
                                <a
                                  href={safeHref}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="copy-mini-btn danger-solid"
                                  onClick={() => setConfirmOpenUrl(null)}
                                >
                                  Confirm Open
                                </a>
                                <button
                                  type="button"
                                  className="copy-mini-btn"
                                  onClick={() => setConfirmOpenUrl(null)}
                                >
                                  Cancel
                                </button>
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <p style={{ fontSize: '13px', color: 'var(--color-text-dark)' }}>No URLs captured.</p>
                  )}
                </div>
              </div>

              <div>
                <h3 className="panel-section-title">Attacker Contact Identifiers</h3>
                <div className="intel-card">

                  {/* Phone Numbers */}
                  <div style={{ marginBottom: '16px' }}>
                    <div className="card-title" style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>Phone Numbers</div>
                    {selectedAttacker.attackerIdentifiers?.phoneNumbers?.length > 0 ? (
                      selectedAttacker.attackerIdentifiers.phoneNumbers.map((phone, i) => {
                        const copyKey = `phone-${i}`;
                        return (
                          <div key={i} className="threat-tag danger">
                            <span>{phone}</span>
                            <button
                              type="button"
                              className="copy-mini-btn"
                              onClick={() => handleCopy(String(phone), copyKey)}
                            >
                              {copiedKey === copyKey ? 'Copied' : 'Copy'}
                            </button>
                          </div>
                        );
                      })
                    ) : (
                      <p style={{ fontSize: '13px', color: 'var(--color-text-dark)' }}>No phone numbers captured.</p>
                    )}
                  </div>

                  {/* Handles */}
                  <div style={{ marginBottom: '16px' }}>
                    <div className="card-title" style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>Handles & Usernames</div>
                    {selectedAttacker.attackerIdentifiers?.handles?.length > 0 ? (
                      selectedAttacker.attackerIdentifiers.handles.map((handle, i) => (
                        <div key={i} className="threat-tag danger">{handle}</div>
                      ))
                    ) : (
                      <p style={{ fontSize: '13px', color: 'var(--color-text-dark)' }}>No social handles captured.</p>
                    )}
                  </div>

                  {/* Aliases */}
                  <div>
                    <div className="card-title" style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>Aliases & Personas Used</div>
                    {selectedAttacker.attackerIdentifiers?.aliases?.length > 0 ? (
                      selectedAttacker.attackerIdentifiers.aliases.map((alias, i) => (
                        <div key={i} className="threat-tag info">{alias}</div>
                      ))
                    ) : (
                      <p style={{ fontSize: '13px', color: 'var(--color-text-dark)' }}>No aliases captured.</p>
                    )}
                  </div>

                </div>
              </div>

            </div>

            {/* Chat Panel: Multi-turn Dialogue Transcript */}
            <div className="chat-panel">
              <div className="chat-header" style={{ flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <span>CONVERSATION LOG</span>
                  {selectedAttacker.associatedChats?.length > 1 ? (
                    <select
                      id="chat-selector"
                      className="chat-select"
                      value={selectedChatId || ''}
                      onChange={(e) => setSelectedChatId(e.target.value)}
                    >
                      {selectedAttacker.associatedChats.map((cid, idx) => (
                        <option key={cid} value={cid}>
                          Chat {idx + 1}: {cid}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span>(chatId: {selectedChatId || 'N/A'})</span>
                  )}
                </div>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <span style={{
                    color: '#fff',
                    background: getPersonaBadgeColor(activePersonaDisplay),
                    padding: '2px 8px',
                    borderRadius: '4px',
                    fontSize: '11px',
                    fontWeight: 700
                  }}>
                    Persona: {PERSONA_LABELS[activePersonaDisplay] || activePersonaDisplay}
                  </span>
                  {conversation?.simulatedHumanDelayMs > 0 && (
                    <span style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>
                      Delay: {conversation.simulatedHumanDelayMs}ms
                    </span>
                  )}
                </div>
              </div>

              <div className="chat-history">
                {loadingChat && !conversation ? (
                  <div className="empty-placeholder">Loading transcript...</div>
                ) : !conversation ? (
                  <div className="empty-placeholder">No conversation log found.</div>
                ) : (
                  conversation.turns.map((turn, i) => {
                    const turnPersona = turn.activePersona || activePersonaDisplay;
                    const turnDelay = turn.humanDelayMs > 0 ? ` • delay ${turn.humanDelayMs}ms` : '';
                    return (
                      <div
                        key={i}
                        className={`chat-bubble-container ${turn.role === 'attacker' ? 'attacker' : 'honeypot'}`}
                      >
                        <div className="chat-sender-label">
                          {turn.role === 'attacker'
                            ? (selectedAttacker.senderName || 'Attacker')
                            : `${PERSONA_LABELS[turnPersona] || turnPersona} (Honeypot)`}
                        </div>
                        <div className="chat-bubble">
                          {turn.text}
                        </div>
                        <div className="chat-bubble-meta">
                          {formatDate(turn.timestamp)}{turn.role === 'honeypot' ? turnDelay : ''}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

          </div>
        )}
      </main>

    </div>
  );
}
