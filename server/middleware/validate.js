import { z } from 'zod'

// Generic validation middleware factory
export function validate(schema) {
  return (req, res, next) => {
    try {
      req.body = schema.parse(req.body || {})
      next()
    } catch (e) {
      const errors = e.errors ? e.errors.map(err => `${err.path.join('.')}: ${err.message}`) : [e.message]
      res.status(400).json({ error: 'Validation failed', details: errors })
    }
  }
}

export function validateBody(schema) {
  return (req, res, next) => {
    try {
      req.body = schema.parse(req.body || {})
      next()
    } catch (e) {
      const errors = e.errors ? e.errors.map(err => `${err.path.join('.')}: ${err.message}`) : [e.message]
      res.status(400).json({ error: 'Validation failed', details: errors })
    }
  }
}

export const callSchema = z.object({
  company_id: z.number().int().positive(),
  outcome: z.string().optional(),
}).passthrough()

export const companySchema = z.object({
  name: z.string().min(1, 'Name is required').max(200),
  website: z.string().optional(),
  location: z.string().max(200).optional(),
  traffic_light: z.enum(['Green', 'Amber', 'Red']).optional(),
}).passthrough()

// Common schemas
export const schemas = {
  companyCreate: z.object({
    name: z.string().min(1, 'Name is required').max(200),
    website: z.string().url().optional().or(z.literal('')),
    location: z.string().max(200).optional(),
    traffic_light: z.enum(['Green', 'Amber', 'Red']).optional(),
  }).passthrough(),
  aiConfig: z.object({
    mode: z.enum(['auto', 'online', 'local']).optional(),
    provider: z.string().optional(),
    model: z.string().optional(),
    api_key: z.string().optional(),
    ollama_url: z.string().url().optional().or(z.literal('')),
    ollama_model: z.string().optional(),
    ollama_type: z.enum(['local', 'cloud', 'windows', 'free', 'rulebased']).optional(),
    ollama_token: z.string().optional(),
    dailyLimit: z.number().int().min(1).max(1000).optional(),
  }).passthrough(),
  writeBack: z.object({
    companyId: z.number().int().positive(),
    changes: z.record(z.any()),
    approved: z.boolean(),
  }),
  rollback: z.object({
    transactionId: z.string().min(1),
  }),
}
