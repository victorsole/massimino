import OpenAI from 'openai'

/**
 * The AI clients are made when they are first used, never on import: without a key the library
 * throws, and these files are loaded by almost every route. Massimino must run without AI.
 */
let openai: OpenAI | null = null
let mistral: OpenAI | null = null

export const openaiClient = (): OpenAI =>
  (openai ??= new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
    organization: process.env.OPENAI_ORG_ID,
    project: process.env.OPENAI_PROJECT,
  }))

/** Mistral speaks the same language as OpenAI. */
export const mistralClient = (): OpenAI =>
  (mistral ??= new OpenAI({
    apiKey: process.env.MISTRAL_API_KEY,
    baseURL: 'https://api.mistral.ai/v1',
    organization: null,
    project: null,
  }))
