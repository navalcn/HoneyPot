import mongoose from 'mongoose';
import { upiIdSchema, bankAccountSchema, linkSchema } from './sharedSchemas.js';

const attackerProfileSchema = new mongoose.Schema({
  senderId: {
    type: String,
    required: true,
    unique: true,
    index: true
  },
  senderName: {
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
  isScam: {
    type: Boolean,
    default: true
  },
  isBlocked: {
    type: Boolean,
    default: false
  },
  blockReason: {
    type: String,
    default: ''
  },
  blockedAt: {
    type: Date,
    default: null
  },
  blockedAttemptsCount: {
    type: Number,
    default: 0
  },
  lastBlockedAttempt: {
    type: Date,
    default: null
  },
  confidence: {
    type: Number,
    default: 0
  },
  classificationReasoning: {
    type: String,
    default: ''
  },
  financialDetails: {
    upiIds: [upiIdSchema],      // { id, confidence: 'high'|'low' }
    bankAccounts: [bankAccountSchema],
    cards: [{ type: String }]
  },
  links: [linkSchema],
  threatEnrichment: {
    type: mongoose.Schema.Types.Mixed,
    default: null
  },
  attackerIdentifiers: {
    phoneNumbers: [{ type: String }],
    aliases: [{ type: String }],
    handles: [{ type: String }]
  },
  associatedChats: [{
    type: String,
    default: []
  }]
}, {
  timestamps: true
});

const AttackerProfile = mongoose.model('AttackerProfile', attackerProfileSchema);

export default AttackerProfile;
