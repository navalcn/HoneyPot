import Conversation from '../models/Conversation.js';
import KnownContact from '../models/KnownContact.js';
import AttackerProfile from '../models/AttackerProfile.js';
import { runHoneypotAgent } from '../../../agent/src/graphGroq.js';
import { extractAllThreatIntel } from '../../../agent/src/utils/extractor.js';
import { enrichThreatIntelligence } from '../utils/threatEnricher.js';
import { extractMultiModalThreats } from '../../../agent/src/utils/multimodalExtractor.js';

// In-memory per-chat queue to serialize concurrent/burst messages per chatId
const chatQueues = new Map();

const serializeChatRequest = (chatId, fn) => {
  const previous = chatQueues.get(chatId) || Promise.resolve();
  let resolveCurrent;
  const current = new Promise(resolve => { resolveCurrent = resolve; });
  chatQueues.set(chatId, current);

  return previous
    .then(fn)
    .finally(() => {
      resolveCurrent();
      if (chatQueues.get(chatId) === current) {
        chatQueues.delete(chatId);
      }
    });
};

// Helper: safely extract domain from a URL
const extractDomainFromUrl = (urlStr = '') => {
  try {
    return new URL(urlStr).hostname.replace(/^www\./i, '').toLowerCase();
  } catch {
    const match = String(urlStr).match(/^(?:https?:\/\/)?(?:www\.)?([^\s\/?#]+)/i);
    return match ? match[1].toLowerCase() : '';
  }
};

// Helper: merge URL enrichment lists cleanly by lowercased URL
const mergeUrlReputations = (existingList = [], incomingList = []) => {
  const map = new Map();
  for (const item of existingList || []) {
    if (item?.url) map.set(item.url.toLowerCase(), item);
  }
  for (const item of incomingList || []) {
    if (item?.url) map.set(item.url.toLowerCase(), item);
  }
  return Array.from(map.values());
};

// Helper: ensure threatIntelligence always has all expected containers
const emptyThreatIntel = () => ({
  financialDetails: { upiIds: [], bankAccounts: [], cards: [] },
  links: [],
  attackerIdentifiers: { phoneNumbers: [], aliases: [], handles: [] }
});

/**
 * Handles incoming messages from Telegram (routed via n8n).
 * POST /api/honeypot/incoming
 */
export const handleIncomingMessage = async (req, res) => {
  const { chatId, senderId, senderName, text, receivedAt } = req.body || {};

  // 1. Strict input validation
  if (
    typeof chatId !== 'string' || !chatId.trim() ||
    typeof senderId !== 'string' || !senderId.trim() ||
    typeof text !== 'string'
  ) {
    return res.status(400).json({
      error: 'Invalid or missing parameters: chatId (non-empty string), senderId (non-empty string), and text (string) are required.'
    });
  }

  const normalizedChatId = chatId.trim();
  const normalizedSenderId = senderId.trim();
  const normalizedSenderName = typeof senderName === 'string' && senderName.trim() ? senderName.trim() : 'Unknown Attacker';

  // Process this chat's messages sequentially using the serializer (prevents races on bursts & block counters)
  try {
    const result = await serializeChatRequest(normalizedChatId, async () => {
      // 2. Check if the sender is whitelisted as a known contact
      const whitelisted = await KnownContact.findOne({ senderId: normalizedSenderId });
      if (whitelisted) {
        console.log(`Whitelisted contact detected (senderId: ${normalizedSenderId}). Passing through.`);
        return {
          statusCode: 200,
          payload: {
            isKnownContact: true,
            isBlocked: false,
            reply: null,
            endConversation: true
          }
        };
      }

      // 3. Handle /start or /reset commands without leaking them to operator chat as "whitelisted"
      const trimmedText = text.trim();
      if (trimmedText === '/start' || trimmedText === '/reset') {
        const deletedConv = await Conversation.deleteOne({ chatId: normalizedChatId });
        let deletedProfile = { deletedCount: 0 };

        if (trimmedText === '/reset') {
          // True clean slate: remove AttackerProfile (confidence, IOCs, block state, enrichment) for this sender
          deletedProfile = await AttackerProfile.deleteOne({ senderId: normalizedSenderId });
        } else {
          // On /start, unlink the cleared chatId and delete the profile if no other chats remain
          const profile = await AttackerProfile.findOne({ senderId: normalizedSenderId });
          if (profile) {
            profile.associatedChats = (profile.associatedChats || []).filter(cid => cid !== normalizedChatId);
            if (profile.associatedChats.length === 0) {
              deletedProfile = await AttackerProfile.deleteOne({ senderId: normalizedSenderId });
            } else {
              await profile.save();
            }
          }
        }

        console.log(`[Reset] Command ${trimmedText} for chatId=${normalizedChatId}, senderId=${normalizedSenderId} (convDeleted=${deletedConv.deletedCount}, profileDeleted=${deletedProfile.deletedCount})`);

        return {
          statusCode: 200,
          payload: {
            isKnownContact: false,
            isCommand: true,
            isBlocked: false,
            reply: null,
            endConversation: true
          }
        };
      }

      // 4. Automated Blocking Enforcement (atomic counter increment avoids lost updates)
      let conversation = await Conversation.findOne({ chatId: normalizedChatId });
      const existingAttacker = await AttackerProfile.findOne({ senderId: normalizedSenderId });

      if (existingAttacker && (existingAttacker.isBlocked || (existingAttacker.isScam && conversation?.isConversationEnded))) {
        const updatedProfile = await AttackerProfile.findOneAndUpdate(
          { senderId: normalizedSenderId },
          {
            $set: { isBlocked: true, lastBlockedAttempt: new Date() },
            $inc: { blockedAttemptsCount: 1 }
          },
          { new: true }
        );

        console.log(`🚫 [AUTO-BLOCK ENFORCED] Inbound message from flagged scammer blocked! (senderId: ${normalizedSenderId}, Name: ${updatedProfile?.senderName || 'Scammer'}, Attempts: ${updatedProfile?.blockedAttemptsCount})`);

        return {
          statusCode: 200,
          payload: {
            isKnownContact: false,
            isBlocked: true,
            isScam: true,
            reply: null, // Silent drop / no honeypot reply to blocked scammers
            endConversation: true,
            message: "Sender is flagged as a confirmed scammer. Inbound communication blocked."
          }
        };
      }

      // If previous conversation completed its lifecycle, archive and start a fresh session
      if (conversation && conversation.isConversationEnded) {
        console.log(`Previous conversation for ${normalizedChatId} ended. Starting a fresh session.`);
        conversation.chatId = `${normalizedChatId}_archived_${Date.now()}`;
        await conversation.save();
        conversation = null;
      }

      if (!conversation) {
        conversation = new Conversation({
          chatId: normalizedChatId,
          senderId: normalizedSenderId,
          senderName: normalizedSenderName,
          turns: []
        });
        console.log(`Starting new honeypot conversation session for chatId: ${normalizedChatId}`);
      } else if (normalizedSenderName !== 'Unknown Attacker' && (!conversation.senderName || conversation.senderName === 'Unknown Attacker')) {
        conversation.senderName = normalizedSenderName;
      }

      // 5. Append attacker's turn and increment turn counter
      conversation.turns.push({
        role: 'attacker',
        text,
        timestamp: receivedAt && !Number.isNaN(Date.parse(receivedAt)) ? new Date(receivedAt) : new Date()
      });
      conversation.turnCount = (conversation.turnCount || 0) + 1;

      // Lock persona once a scam turn has been engaged so voice never flips mid-conversation
      const personaLocked = Boolean(conversation.isScam && conversation.activePersona);
      const engagedTurnCount = (conversation.turnScores || []).filter(ts => (ts.score || 0) >= 3).length;
      const knownIocs = {
        upiIds: (conversation.threatIntelligence?.financialDetails?.upiIds || []).map(u => u?.id || u).filter(Boolean),
        bankAccounts: (conversation.threatIntelligence?.financialDetails?.bankAccounts || []).map(b => b?.accountNumber).filter(Boolean),
        links: (conversation.threatIntelligence?.links || []).map(l => l?.url).filter(Boolean),
        phoneNumbers: conversation.threatIntelligence?.attackerIdentifiers?.phoneNumbers || [],
        handles: conversation.threatIntelligence?.attackerIdentifiers?.handles || []
      };

      // 6. Invoke LangGraph Agent
      const agentResult = await runHoneypotAgent({
        chatId: normalizedChatId,
        turns: conversation.turns,
        turnCount: conversation.turnCount,
        engagedTurnCount,
        knownIocs,
        activePersona: conversation.activePersona,
        scamCategory: conversation.scamCategory,
        personaLocked
      });

      const resolvedPersona = agentResult.activePersona || conversation.activePersona || 'KAMLA_DEVI';
      const resolvedDelayMs = agentResult.humanDelayMs || 0;

      // 7. If agent replied (non-null), append honeypot's response turn with turn-level metadata
      if (agentResult.reply) {
        conversation.turns.push({
          role: 'honeypot',
          text: agentResult.reply,
          activePersona: resolvedPersona,
          humanDelayMs: resolvedDelayMs,
          timestamp: new Date()
        });
      }

      // 8. Persist per-turn scam score (skip recording bogus score when LLM errored)
      if (!agentResult.error) {
        conversation.turnScores.push({
          turnNumber: conversation.turnCount,
          score:      agentResult.scamScore  ?? 0,
          reasoning:  agentResult.scamReason ?? '',
          timestamp:  new Date()
        });
      }

      // 9. Determine scam state monotonically (don't let a neutral filler turn flip true -> false;
      //    only final classificationNode on disengagement can overturn an earlier scam flag)
      const isScamThisTurn = !agentResult.error && ((agentResult.scamScore >= 6) || Boolean(agentResult.isScam));
      const nextIsScam = agentResult.isConversationEnded
        ? Boolean(agentResult.isScam)
        : Boolean(conversation.isScam || isScamThisTurn);

      // 10. Live Threat Intelligence extraction on any scam turn
      let currentThreatIntel = agentResult.threatIntelligence || conversation.threatIntelligence || null;

      if ((isScamThisTurn || nextIsScam) && !agentResult.threatIntelligence) {
        try {
          console.log(`[Live Threat Extraction] Extracting IOCs for chatId: ${normalizedChatId} (Score: ${agentResult.scamScore}/10)...`);
          currentThreatIntel = await extractAllThreatIntel(conversation.turns);
        } catch (err) {
          console.warn('Threat extraction warning:', err.message);
        }
      }

      // 11. Merge multimodal OCR or QR payloads if provided (2.A)
      if (req.body.qrPayload || req.body.textOCR) {
        const mmIntel = extractMultiModalThreats({
          qrPayload: req.body.qrPayload,
          textOCR: req.body.textOCR
        });
        if (mmIntel.upiIds.length > 0 || mmIntel.phishingUrls.length > 0) {
          currentThreatIntel = currentThreatIntel ? {
            financialDetails: {
              upiIds: [...(currentThreatIntel.financialDetails?.upiIds || [])],
              bankAccounts: [...(currentThreatIntel.financialDetails?.bankAccounts || [])],
              cards: [...(currentThreatIntel.financialDetails?.cards || [])]
            },
            links: [...(currentThreatIntel.links || [])],
            attackerIdentifiers: {
              phoneNumbers: [...(currentThreatIntel.attackerIdentifiers?.phoneNumbers || [])],
              aliases: [...(currentThreatIntel.attackerIdentifiers?.aliases || [])],
              handles: [...(currentThreatIntel.attackerIdentifiers?.handles || [])]
            }
          } : emptyThreatIntel();

          mmIntel.upiIds.forEach(u => {
            const uId = String(u.id || u.upiId || '').trim().toLowerCase();
            if (!uId) return;
            const uConf = String(u.confidence || 'high').toLowerCase() === 'low' ? 'low' : 'high';
            const existingIdx = currentThreatIntel.financialDetails.upiIds.findIndex(
              existing => String(existing?.id || existing || '').trim().toLowerCase() === uId
            );
            if (existingIdx === -1) {
              currentThreatIntel.financialDetails.upiIds.push({ id: uId, confidence: uConf });
            } else if (currentThreatIntel.financialDetails.upiIds[existingIdx]?.confidence === 'low' && uConf === 'high') {
              currentThreatIntel.financialDetails.upiIds[existingIdx] = { id: uId, confidence: 'high' };
            }
          });

          mmIntel.phishingUrls.forEach(p => {
            if (!p?.url) return;
            if (!currentThreatIntel.links.some(l => String(l.url || '').toLowerCase() === p.url.toLowerCase())) {
              currentThreatIntel.links.push({
                url: p.url,
                domain: p.domain || extractDomainFromUrl(p.url),
                description: p.description || 'Extracted from QR/OCR'
              });
            }
          });
        }
      }

      // 12. Enrich extracted URLs with URLhaus & domain heuristics (2.C)
      let enrichmentData = conversation.threatEnrichment || null;
      if (currentThreatIntel && Array.isArray(currentThreatIntel.links) && currentThreatIntel.links.length > 0) {
        try {
          const enriched = await enrichThreatIntelligence(currentThreatIntel);
          if (enriched?.enrichment?.urlReputations?.length > 0) {
            const mergedReps = mergeUrlReputations(
              enrichmentData?.urlReputations || [],
              enriched.enrichment.urlReputations
            );
            enrichmentData = { urlReputations: mergedReps };
          }
        } catch (enrichErr) {
          console.warn('[Enrichment Warning]:', enrichErr.message);
        }
      }

      conversation.isScam = nextIsScam;
      conversation.confidence = agentResult.error
        ? conversation.confidence
        : (agentResult.confidence || (agentResult.scamScore >= 8 ? 0.95 : (nextIsScam ? 0.8 : 0)));
      conversation.isConversationEnded = Boolean(agentResult.isConversationEnded);
      conversation.classificationReasoning = agentResult.error
        ? conversation.classificationReasoning
        : (agentResult.classificationReasoning || agentResult.scamReason || conversation.classificationReasoning);
      conversation.activePersona = resolvedPersona;
      conversation.scamCategory = agentResult.scamCategory || conversation.scamCategory || 'general_fraud';
      conversation.stallingStage = agentResult.stallingStage || conversation.stallingStage || 1;
      conversation.simulatedHumanDelayMs = resolvedDelayMs;
      conversation.threatIntelligence = currentThreatIntel;
      conversation.threatEnrichment = enrichmentData;

      await conversation.save();
      console.log(`[Logged Turn ${conversation.turnCount}] ChatId: ${normalizedChatId} | Persona: ${conversation.activePersona} | Stage: ${conversation.stallingStage} | Score: ${agentResult.scamScore} | Typing Delay: ${conversation.simulatedHumanDelayMs}ms`);

      // 13. Real-time AttackerProfile creation/update in DB for immediate dashboard alerts
      if (conversation.isScam) {
        try {
          let profile = await AttackerProfile.findOne({ senderId: conversation.senderId });
          if (!profile) {
            profile = new AttackerProfile({
              senderId: conversation.senderId,
              senderName: conversation.senderName || 'Anonymous Scammer',
              ...emptyThreatIntel(),
              associatedChats: []
            });
            console.log(`[AttackerProfile] Creating new profile for senderId: ${conversation.senderId} (${profile.senderName})`);
          }

          profile.isScam = true;
          profile.activePersona = conversation.activePersona;
          profile.scamCategory = conversation.scamCategory;
          profile.confidence = Math.max(profile.confidence || 0, conversation.confidence || 0);
          profile.classificationReasoning = conversation.classificationReasoning || agentResult.scamReason;
          if (conversation.senderName && (!profile.senderName || profile.senderName === 'Unknown Attacker')) {
            profile.senderName = conversation.senderName;
          }

          if (currentThreatIntel) {
            // UPI IDs merge (case-insensitive, high confidence wins)
            const upiMap = new Map();
            (profile.financialDetails?.upiIds || []).forEach(u => {
              const id = String(typeof u === 'string' ? u : (u?.id || '')).trim().toLowerCase();
              const conf = typeof u === 'object' && u?.confidence ? u.confidence : 'low';
              if (id) upiMap.set(id, { id, confidence: conf });
            });
            (currentThreatIntel.financialDetails?.upiIds || []).forEach(u => {
              const id = String(typeof u === 'string' ? u : (u?.id || u?.upiId || '')).trim().toLowerCase();
              const conf = typeof u === 'object' && u?.confidence ? String(u.confidence).toLowerCase() : 'high';
              if (id) {
                const normalizedConf = conf === 'high' ? 'high' : 'low';
                const existing = upiMap.get(id);
                if (!existing || (existing.confidence === 'low' && normalizedConf === 'high')) {
                  upiMap.set(id, { id, confidence: normalizedConf });
                }
              }
            });
            profile.financialDetails.upiIds = Array.from(upiMap.values());

            // Cards merge
            const cardSet = new Set([...(profile.financialDetails?.cards || []), ...(currentThreatIntel.financialDetails?.cards || [])]);
            profile.financialDetails.cards = Array.from(cardSet);

            // Bank accounts merge
            const newAccounts = currentThreatIntel.financialDetails?.bankAccounts || [];
            if (!profile.financialDetails.bankAccounts) profile.financialDetails.bankAccounts = [];
            newAccounts.forEach(newAcc => {
              if (newAcc?.accountNumber && !profile.financialDetails.bankAccounts.some(acc => acc.accountNumber === newAcc.accountNumber)) {
                profile.financialDetails.bankAccounts.push(newAcc);
              }
            });

            // Links merge
            const newLinks = currentThreatIntel.links || [];
            if (!profile.links) profile.links = [];
            newLinks.forEach(newLink => {
              if (newLink?.url && !profile.links.some(l => l.url.toLowerCase() === newLink.url.toLowerCase())) {
                profile.links.push({
                  url: newLink.url,
                  domain: newLink.domain || extractDomainFromUrl(newLink.url),
                  description: newLink.description || 'Shared by attacker'
                });
              }
            });

            // Phone numbers merge
            const phoneSet = new Set([...(profile.attackerIdentifiers?.phoneNumbers || []), ...(currentThreatIntel.attackerIdentifiers?.phoneNumbers || [])]);
            profile.attackerIdentifiers.phoneNumbers = Array.from(phoneSet);

            // Aliases merge
            const aliasSet = new Set([...(profile.attackerIdentifiers?.aliases || []), ...(currentThreatIntel.attackerIdentifiers?.aliases || [])]);
            profile.attackerIdentifiers.aliases = Array.from(aliasSet);

            // Handles merge
            const handleSet = new Set([...(profile.attackerIdentifiers?.handles || []), ...(currentThreatIntel.attackerIdentifiers?.handles || [])]);
            profile.attackerIdentifiers.handles = Array.from(handleSet);
          }

          if (enrichmentData?.urlReputations?.length > 0) {
            const mergedReps = mergeUrlReputations(
              profile.threatEnrichment?.urlReputations || [],
              enrichmentData.urlReputations
            );
            profile.threatEnrichment = { urlReputations: mergedReps };
            profile.markModified('threatEnrichment');
          }

          if (!profile.associatedChats.includes(normalizedChatId)) {
            profile.associatedChats.push(normalizedChatId);
          }

          // If honeypot finished its stalling lifecycle and confirmed scam, enforce permanent block
          if (agentResult.isConversationEnded) {
            profile.isBlocked = true;
            profile.blockedAt = profile.blockedAt || new Date();
            profile.blockReason = 'Autonomous Honeypot: Stalling complete and threat intel extracted';
            console.log(`🔒 [PERMANENT BLOCK APPLIED] Sender ${profile.senderName} (${profile.senderId}) is now permanently blocked.`);
          }

          profile.markModified('financialDetails');
          profile.markModified('attackerIdentifiers');
          profile.markModified('links');
          profile.markModified('associatedChats');

          await profile.save();
          console.log(`🚨 LIVE ALERT BROADCAST: Attacker Profile updated for ${profile.senderName}! Flagged UPIs: ${profile.financialDetails.upiIds.map(u => u.id).join(', ') || 'None'}`);
        } catch (err) {
          console.error('Error saving AttackerProfile:', err);
        }
      } else if (agentResult.isConversationEnded) {
        // Keep profile in sync if final classification overturned an earlier suspicion
        await AttackerProfile.findOneAndUpdate(
          { senderId: conversation.senderId, isBlocked: false },
          { $set: { isScam: false, classificationReasoning: conversation.classificationReasoning } }
        );
      }

      // Optional live anti-fingerprinting delay (set ENABLE_LIVE_DELAY=true to delay HTTP response)
      if (process.env.ENABLE_LIVE_DELAY === 'true' && conversation.simulatedHumanDelayMs > 0 && agentResult.reply) {
        console.log(`⏳ [Live Delay Active] Simulating human typing pause: ${conversation.simulatedHumanDelayMs}ms before sending reply...`);
        await new Promise(resolve => setTimeout(resolve, conversation.simulatedHumanDelayMs));
      }

      return {
        statusCode: 200,
        payload: {
          isKnownContact: false,
          reply: agentResult.reply,
          activePersona: conversation.activePersona,
          scamCategory: conversation.scamCategory,
          stallingStage: conversation.stallingStage,
          humanDelayMs: conversation.simulatedHumanDelayMs,
          delayBreakdown: agentResult.delayBreakdown || null,
          endReason: agentResult.endReason || '',
          endConversation: Boolean(agentResult.isConversationEnded),
          isScam: conversation.isScam,
          isBlocked: Boolean(agentResult.isConversationEnded && conversation.isScam),
          confidence: conversation.confidence,
          classificationReasoning: conversation.classificationReasoning,
          threatIntelligence: currentThreatIntel,
          threatEnrichment: conversation.threatEnrichment
        }
      };
    });

    return res.status(result.statusCode).json(result.payload);
  } catch (error) {
    console.error('Error in handleIncomingMessage controller:', error);
    return res.status(500).json({
      error: 'An internal server error occurred while processing the agent conversation.'
    });
  }
};


/**
 * Exposes a feed of recent alerts / flagged attacker profiles.
 * GET /api/honeypot/alerts?limit=100&skip=0
 */
export const getRecentAlerts = async (req, res) => {
  try {
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 100, 1), 500);
    const skip = Math.max(parseInt(req.query.skip, 10) || 0, 0);

    let alerts = await AttackerProfile.find().sort({ updatedAt: -1, createdAt: -1 }).skip(skip).limit(limit);

    // Fallback sync: If AttackerProfile is empty on first page, sync from flagged scam Conversations
    if (skip === 0 && (!alerts || alerts.length === 0)) {
      const scamConvs = await Conversation.find({ isScam: true }).sort({ updatedAt: -1 }).limit(limit);
      for (const conv of scamConvs) {
        let profile = await AttackerProfile.findOne({ senderId: conv.senderId });
        if (!profile) {
          profile = new AttackerProfile({
            senderId: conv.senderId,
            senderName: conv.senderName || 'Anonymous Scammer',
            activePersona: conv.activePersona || 'KAMLA_DEVI',
            scamCategory: conv.scamCategory || 'general_fraud',
            isScam: true,
            confidence: conv.confidence || 0.9,
            classificationReasoning: conv.classificationReasoning || 'Flagged during honeypot dialogue',
            financialDetails: conv.threatIntelligence?.financialDetails || { upiIds: [], bankAccounts: [], cards: [] },
            links: conv.threatIntelligence?.links || [],
            threatEnrichment: conv.threatEnrichment || null,
            attackerIdentifiers: conv.threatIntelligence?.attackerIdentifiers || { phoneNumbers: [], aliases: [], handles: [] },
            associatedChats: [conv.chatId]
          });
          await profile.save();
        }
      }
      alerts = await AttackerProfile.find().sort({ updatedAt: -1, createdAt: -1 }).skip(skip).limit(limit);
    }

    return res.status(200).json(alerts);
  } catch (error) {
    console.error('Error in getRecentAlerts controller:', error);
    return res.status(500).json({
      error: 'An internal server error occurred while fetching alerts.'
    });
  }
};

/**
 * Whitelists a sender ID so their messages bypass the honeypot pipeline.
 * POST /api/honeypot/whitelist
 */
export const addKnownContact = async (req, res) => {
  try {
    const { senderId, name } = req.body || {};

    if (typeof senderId !== 'string' || !senderId.trim()) {
      return res.status(400).json({ error: 'senderId (non-empty string) is required to whitelist a contact.' });
    }

    const cleanId = senderId.trim();
    const cleanName = typeof name === 'string' && name.trim() ? name.trim() : 'Whitelisted User';

    let contact = await KnownContact.findOne({ senderId: cleanId });
    if (contact) {
      if (cleanName !== 'Whitelisted User' && contact.name !== cleanName) {
        contact.name = cleanName;
        await contact.save();
      }
      await AttackerProfile.findOneAndUpdate(
        { senderId: cleanId, isBlocked: true },
        { $set: { isBlocked: false, blockReason: 'Whitelisted by operator' } }
      );
      return res.status(200).json({
        success: true,
        message: 'Contact is already whitelisted.',
        contact
      });
    }

    try {
      contact = new KnownContact({ senderId: cleanId, name: cleanName });
      await contact.save();
    } catch (saveErr) {
      if (saveErr.code === 11000) {
        contact = await KnownContact.findOne({ senderId: cleanId });
        return res.status(200).json({
          success: true,
          message: 'Contact is already whitelisted.',
          contact
        });
      }
      throw saveErr;
    }

    // Ensure whitelisted contacts aren't left blocked in AttackerProfile
    await AttackerProfile.findOneAndUpdate(
      { senderId: cleanId, isBlocked: true },
      { $set: { isBlocked: false, blockReason: 'Whitelisted by operator' } }
    );

    console.log(`Whitelisted contact registered: ${cleanId} (${contact.name})`);

    return res.status(201).json({
      success: true,
      message: 'Contact successfully whitelisted.',
      contact
    });

  } catch (error) {
    console.error('Error in addKnownContact controller:', error);
    return res.status(500).json({
      error: 'An internal server error occurred while whitelisting the contact.'
    });
  }
};

/**
 * Retrieves all whitelisted known contacts.
 * GET /api/honeypot/contacts
 */
export const getKnownContacts = async (req, res) => {
  try {
    const contacts = await KnownContact.find().sort({ createdAt: -1 });
    return res.status(200).json(contacts);
  } catch (error) {
    console.error('Error in getKnownContacts controller:', error);
    return res.status(500).json({ error: 'An internal server error occurred while fetching contacts.' });
  }
};

/**
 * Removes a whitelisted contact by senderId.
 * DELETE /api/honeypot/contacts/:senderId
 */
export const deleteKnownContact = async (req, res) => {
  try {
    const { senderId } = req.params;
    const result = await KnownContact.findOneAndDelete({ senderId });
    if (!result) {
      return res.status(404).json({ error: 'Contact not found.' });
    }
    console.log(`Whitelisted contact removed: ${senderId} (${result.name})`);
    return res.status(200).json({ success: true, message: `Contact ${result.name} removed from whitelist.` });
  } catch (error) {
    console.error('Error in deleteKnownContact controller:', error);
    return res.status(500).json({ error: 'An internal server error occurred while removing the contact.' });
  }
};

/**
 * Retrieves all conversation records.
 * GET /api/honeypot/conversations
 */
export const getAllConversations = async (req, res) => {
  try {
    const conversations = await Conversation.find().sort({ updatedAt: -1 });
    return res.status(200).json(conversations);
  } catch (error) {
    console.error('Error in getAllConversations controller:', error);
    return res.status(500).json({
      error: 'An internal server error occurred while fetching conversations.'
    });
  }
};

/**
 * Retrieves a single conversation by chatId.
 * GET /api/honeypot/conversations/:chatId
 */
export const getConversationById = async (req, res) => {
  try {
    const { chatId } = req.params;
    const conversation = await Conversation.findOne({ chatId });
    if (!conversation) {
      return res.status(404).json({ error: 'Conversation not found.' });
    }
    return res.status(200).json(conversation);
  } catch (error) {
    console.error('Error in getConversationById controller:', error);
    return res.status(500).json({
      error: 'An internal server error occurred while fetching the conversation.'
    });
  }
};

/**
 * Manually toggle block/unblock for a senderId.
 * POST /api/honeypot/block-toggle
 */
export const toggleBlockSender = async (req, res) => {
  try {
    const { senderId, block } = req.body || {};
    if (typeof senderId !== 'string' || !senderId.trim()) {
      return res.status(400).json({ error: 'senderId (non-empty string) is required.' });
    }

    const cleanId = senderId.trim();
    let profile = await AttackerProfile.findOne({ senderId: cleanId });
    if (!profile) {
      if (block === false) {
        return res.status(404).json({ error: 'AttackerProfile not found for this senderId.' });
      }
      profile = new AttackerProfile({
        senderId: cleanId,
        senderName: 'Manually Blocked Sender',
        isScam: true,
        ...emptyThreatIntel(),
        associatedChats: []
      });
    }

    const newBlockState = block !== undefined ? Boolean(block) : !profile.isBlocked;
    profile.isBlocked = newBlockState;
    if (newBlockState) {
      profile.blockedAt = new Date();
      profile.blockReason = 'Manually blocked by SOC Analyst from Honeypot Console';
    } else {
      profile.blockReason = 'Unblocked by SOC Analyst';
    }

    await profile.save();
    console.log(`[Block Toggle] SenderId ${cleanId} is now ${newBlockState ? 'BLOCKED 🚫' : 'UNBLOCKED 🟢'}`);

    return res.status(200).json({
      success: true,
      senderId: cleanId,
      isBlocked: profile.isBlocked,
      blockedAttemptsCount: profile.blockedAttemptsCount || 0,
      blockReason: profile.blockReason
    });
  } catch (error) {
    console.error('Error in toggleBlockSender controller:', error);
    return res.status(500).json({
      error: 'An internal server error occurred while updating block status.'
    });
  }
};
