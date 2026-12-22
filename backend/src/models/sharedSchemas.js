import mongoose from 'mongoose';

// Shared IOC sub-schemas used across Conversation and AttackerProfile
export const upiIdSchema = new mongoose.Schema({
  id:         { type: String, default: '' },
  confidence: { type: String, enum: ['high', 'low'], default: 'low' }
}, { _id: false });

export const bankAccountSchema = new mongoose.Schema({
  accountNumber: { type: String, default: '' },
  ifsc:          { type: String, default: '' },
  bankName:      { type: String, default: '' }
}, { _id: false });

export const linkSchema = new mongoose.Schema({
  url:         { type: String, default: '' },
  domain:      { type: String, default: '' },
  description: { type: String, default: '' }
}, { _id: false });
