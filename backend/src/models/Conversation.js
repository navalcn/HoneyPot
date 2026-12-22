import mongoose from 'mongoose';
import { upiIdSchema, bankAccountSchema, linkSchema } from './sharedSchemas.js';

const turnSchema = new mongoose.Schema({
  role: {
    type: String,
    enum: ['attacker', 'honeypot'],
    required: true
  },
  text: {
    type: String,
    required: true
  },
  activePersona: {
    type: String,
    default: null
  },
  humanDelayMs: {
    type: Number,
    default: 0
  },
  timestamp: {
    type: Date,
    default: Date.now
  }
});

const threatIntelligenceSchema = new mongoose.Schema({
  financialDetails: {
    upiIds: [upiIdSchema],      // { id, confidence: 'high'|'low' }
    bankAccounts: [bankAccountSchema],
    cards: [{ type: String }]
  },
  links: [linkSchema],
  attackerIdentifiers: {
    phoneNumbers: [{ type: String }],
    aliases: [{ type: String }],
    handles: [{ type: String }]
  }
}, { _id: false });

const conversationSchema = new mongoose.Schema({
  chatId: {
    type: String,
    required: true,
    unique: true,
    index: true
  },
  senderId: {
    type: String,
    required: true,
    index: true
  },
  senderName: {
    type: String,
    default: ''
  },
  turns: [turnSchema],
  // Explicit attacker-turn counter (Issue 3).
  // Incremented by 1 for every inbound attacker message — NOT derived from turns.length,
  // so multi-message bursts before a bot reply are counted correctly.
  turnCount: {
    type: Number,
    default: 0
  },
  // Per-turn score history (Issue 4).
  // Each entry records the scam-likelihood score assigned by the active LLM (Groq) on that attacker turn.
  // Exposed via GET /api/honeypot/conversations/:chatId so the dashboard can chart the trajectory.
  turnScores: [{
    turnNumber: { type: Number, required: true },
    score:      { type: Number, required: true },
    reasoning:  { type: String, default: '' },
    timestamp:  { type: Date,   default: Date.now }
  }],
  isScam: {
    type: Boolean,
    default: false
  },
  confidence: {
    type: Number,
    default: 0
  },
  isConversationEnded: {
    type: Boolean,
    default: false
  },
  classificationReasoning: {
    type: String,
    default: ''
  },
  activePersona: {
    type: String,
    default: 'KAMLA_DEVI'
  },
  scamCategory: {
    type: String,
    default: 'general_fraud'
  },
  stallingStage: {
    type: Number,
    default: 1
  },
  simulatedHumanDelayMs: {
    type: Number,
    default: 0
  },
  threatIntelligence: {
    type: threatIntelligenceSchema,
    default: null
  },
  threatEnrichment: {
    type: mongoose.Schema.Types.Mixed,
    default: null
  }
}, {
  timestamps: true
});

const Conversation = mongoose.model('Conversation', conversationSchema);

export default Conversation;
