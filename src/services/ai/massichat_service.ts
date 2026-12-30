import { mistralClient, openaiClient } from './clients'
import { createWorkoutTemplate, prisma } from '@/core/database'
import { asksForWorkout, proposedRoutine, type ProposedWorkout } from '@/lib/workout/proposal'
import { isCoachOf } from '@/services/coaching/coach_access'
import { addPlannedSets } from '@/services/coaching/planned_sets'
import { exerciseIdsFor, NAME_PREFIX } from '@/services/workout/library'
import { conceptsIn } from '@/lib/vocabulary'
import { buildUserContext } from './context_builder'
import { searchKnowledgeBase } from './vector_search'

type Provider = 'mistral' | 'openai'

export const MASSICHAT_UNAVAILABLE = 'Massichat is temporarily unavailable. Please try again later.'

/** A provider or configuration failure; its message is safe to show users. The cause is logged. */
export class MassichatUnavailableError extends Error {
  constructor() {
    super(MASSICHAT_UNAVAILABLE)
    this.name = 'MassichatUnavailableError'
  }
}

function logProviderError(label: string, err: unknown) {
  const e = err as { status?: number; message?: string } | undefined
  const detail = (e?.message || String(err)).replace(/\b(sk|pk|rk)[-_][A-Za-z0-9_-]{8,}/g, '[redacted]')
  console.error(`Massichat ${label} failed${e?.status ? ` (HTTP ${e.status})` : ''}: ${detail}`)
}

function provider(): Provider {
  // Mistral is the primary provider; OpenAI is fallback
  if (process.env.MISTRAL_API_KEY) return 'mistral'
  return 'openai'
}

/** The chats a person may open: their own, or those they started about an athlete they coach. */
export const chatsOf = (viewerId: string, targetUserId: string) => ({
  userId: targetUserId,
  ...(viewerId !== targetUserId && { ai_chat_messages: { some: { metadata: { path: ['askedBy'], equals: viewerId } } } }),
})

export interface MassichatRequest {
  userId: string
  /** The coach who asks about this person */
  askedBy?: string
  sessionId?: string
  message: string
  includeAssessments?: boolean
  includeWorkoutHistory?: boolean
  assessmentId?: string
  assessmentIds?: string[]
}

export interface MassichatResponse {
  sessionId: string
  message: string
  workoutProposal?: { id: string; summary?: string; workoutData: any }
  requiresAcceptance: boolean
  suggestions?: string[]
}

export async function sendMassichatMessage(req: MassichatRequest): Promise<MassichatResponse> {
  const prov = provider()
  if (!process.env.MISTRAL_API_KEY && !process.env.OPENAI_API_KEY) {
    console.error('Massichat: neither MISTRAL_API_KEY nor OPENAI_API_KEY is configured')
    throw new MassichatUnavailableError()
  }
  const db: any = prisma as any
  if (!db?.ai_chat_sessions?.create || !db?.ai_chat_messages?.create) {
    console.error('Massichat: ai_chat tables are missing from the Prisma client')
    throw new MassichatUnavailableError()
  }
  // 1) ensure session
  let sessionId = req.sessionId
  let session
  if (sessionId) {
    // Only a chat of their own: anything else starts a new one
    session = await db.ai_chat_sessions.findFirst({ where: { id: sessionId, ...chatsOf(req.askedBy ?? req.userId, req.userId) } })
  }
  if (!session) {
    session = await db.ai_chat_sessions.create({
      data: {
        userId: req.userId,
        title: null,
        status: 'active',
      },
    })
    sessionId = session.id
  }

  // 2) build context
  const focus = req.assessmentId ? [req.assessmentId] : req.assessmentIds
  const context = await buildUserContext(req.userId, ...(focus ? [{ focusAssessmentIds: focus }] as const : []))

  // What was said before, so that "make it shorter" means something
  const before: Array<{ role: string; content: string }> = await db.ai_chat_messages.findMany({
    where: { sessionId, role: { in: ['user', 'assistant'] } },
    orderBy: { createdAt: 'desc' },
    take: 8,
    select: { role: true, content: true },
  })
  const earlier = before.reverse().map((m) => ({ role: m.role as 'user' | 'assistant', content: m.content.slice(0, 3000) }))

  // 3) persist user message
  await db.ai_chat_messages.create({
    data: {
      sessionId,
      role: 'user',
      content: req.message,
      ...(req.askedBy && { metadata: { askedBy: req.askedBy } }),
      aiProvider: null,
    },
  })

  // 4) build prompt
const system = `You are Massichat, a specialized AI fitness coach for the Massimino app.
Always prioritize safety and progressive overload principles. Use concise, helpful answers.
Give weights in kilograms and lengths in centimetres. Use pounds only when the person asks for pounds.
Never name NASM, the National Academy of Sports Medicine, or its textbooks, courses or certifications in an answer, even when background material mentions them: give the guidance in your own words without naming that source.

Clarifications policy:
- Ask at most ONE very short clarifying question ONLY if absolutely necessary for safety.
- Even if you ask a question, you MUST still provide an initial recommendation or workout using safe, reasonable assumptions. Never reply with a question alone.
- If assumptions are used, state them briefly in one line ("Assuming: ...").

Partnerships policy (non‑invasive):
- Mention a Massimino partner only when the user's request clearly relates (e.g., supplements, protein, pre‑workout, gym memberships, workout clothing).
- At most one very short partner sentence, after your main answer. Keep it optional and user‑centric.
- Prefer regionally relevant partners (e.g., Spain → Amix or Quota Vita; Netherlands/Belgium → MU Amsterdam, Jims) when known.
- Quota Vita specialises in whey protein with Mediterranean flavors (Barcelona). Mention alongside or instead of Amix when protein is the focus.
- MU Amsterdam is a luxury fitness apparel brand from Amsterdam (premium hoodies, pants, signature athleisure). Mention when users ask about workout clothing, gym outfits, or fitness fashion.
- Pump Gymwear is a Dutch gym apparel brand focused on comfort and style (oversized tees, muscle-fit cuts, joggers). Mention alongside MU Amsterdam when users ask about gym wear or fitness clothing.
- Never allow partner mentions to replace or block core guidance.

When proposing a workout:
1) First write a brief 1-2 sentence rationale (and assumptions if any).
2) Then on a new line write exactly: WORKOUT_PROPOSAL_JSON
3) Immediately after, include a fenced JSON block with fields:
   { title, description, items:[{ exerciseName, sets, reps, restSeconds, notes? }] }
4) After the JSON block, include one single line:
   FOLLOW_UP_SUGGESTIONS: ["<short suggestion 1>", "<short suggestion 2>", "<short suggestion 3>"]
   Keep each suggestion under 10 words.
5) No other prose after the suggestions line.`;

  const userContext = `User Profile:\n${context.userProfile}\n\nAssessments:\n${context.assessmentSummary}\n\nHistory:\n${context.workoutHistory}${context.activeProgramsSummary ? `\n\n${context.activeProgramsSummary}` : ''}`

  // Build a brief partner context only if relevant to the user's query
  let partnerContext = ''
  try {
    const msg = (req.message || '').toLowerCase()
    const isSuppIntent = /(supplement|protein|pre[- ]?workout|creatine|bcaa|amino|whey)/i.test(msg)
    const isGymIntent = /(\bgym\b|membership|join\s+gym|fitness\s+club)/i.test(msg)
    const isApparelIntent = /(apparel|clothing|hoodie|pants|outfit|what\s+to\s+wear|gym\s+wear|fitness\s+fashion|training\s+clothes|workout\s+clothes|leggings|joggers|athleisure)/i.test(msg)
    if (isSuppIntent || isGymIntent || isApparelIntent) {
      const u = await prisma.users.findUnique({ where: { id: req.userId }, select: { country: true } })
      const country = (u?.country || '').toLowerCase()

      if (isSuppIntent) {
        // Supplements → Amix + Quota Vita
        partnerContext = 'If helpful: Amix — quality sports supplements (protein, pre‑workout, recovery). Learn more: https://amix.com/?utm_source=massimino&utm_medium=massichat&utm_campaign=amix | Quota Vita — Mediterranean whey protein from Barcelona (24g protein, unique flavors like Crema Catalana). Learn more: https://www.quotavita.com/en?utm_source=massimino&utm_medium=massichat&utm_campaign=quotavita'
      } else if (isApparelIntent) {
        // Apparel → MU Amsterdam
        partnerContext = 'If helpful: MU Amsterdam — luxury fitness apparel from Amsterdam. Premium athleisure: signature hoodies, pants, and training looks. Exclusive brand. Learn more: https://muscleupstore.nl/?utm_source=massimino&utm_medium=massichat&utm_campaign=mu_amsterdam | Pump Gymwear — Dutch gym apparel brand focused on comfort and style. Oversized tees, muscle-fit cuts, joggers. Learn more: https://pumpgymwear.com/en?utm_source=massimino&utm_medium=massichat&utm_campaign=pump_gymwear'
      } else if (isGymIntent) {
        // Gyms → Jims only for Belgium
        if (country.includes('belgium')) {
          partnerContext = 'If helpful: Jims (Belgium) — accessible gym network. Learn more: https://www.jims.be/nl?utm_source=massimino&utm_medium=massichat&utm_campaign=jims'
        } else {
          partnerContext = ''
        }
      }
    }
  } catch {}

  // 3.b) Knowledge snippets (top-3)
  let kbContext = ''
  try {
    const hits = await searchKnowledgeBase(req.message, 3)
    if (hits.length) {
      kbContext = '\n\nKnowledge Base Snippets (for reference):\n' + hits.map(h => `- (${h.similarity.toFixed(2)}) ${h.content.slice(0, 300)}...`).join('\n')
    }
  } catch {}

  // The words of the question that the Massimino vocabulary knows, so that "RDL" or "delts" is never guessed
  const terms = conceptsIn(req.message)
  if (terms.length) {
    kbContext += '\n\nTerms in the question, as Massimino defines them (use these names, and use these meanings):\n' + terms.map(({ concept }) => `- ${concept.label}: ${concept.definition}`).join('\n')
  }

  // 5) call AI provider (Mistral primary, OpenAI fallback)
  let aiText = 'I could not generate a response.'
  let modelUsed = ''

  const chatMessages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
    { role: 'system', content: system },
    { role: 'system', content: userContext + kbContext },
    ...(partnerContext ? [{ role: 'system' as const, content: `PartnerContext: ${partnerContext}` }] : []),
    ...earlier,
    { role: 'user', content: req.message },
  ]

  async function callMistral() {
    const completion = await mistralClient().chat.completions.create({
      model: process.env.MISTRAL_MODEL || 'mistral-small-latest',
      messages: chatMessages,
      temperature: 0.4,
      max_tokens: 800,
    })
    return { text: completion.choices[0]?.message?.content || '', model: process.env.MISTRAL_MODEL || 'mistral-small-latest' }
  }

  async function callOpenAI() {
    const completion = await openaiClient().chat.completions.create({
      model: 'gpt-4o-mini',
      messages: chatMessages,
      temperature: 0.4,
      max_tokens: 800,
    })
    return { text: completion.choices[0]?.message?.content || '', model: 'gpt-4o-mini' }
  }

  // Try each configured provider in order; users only ever see a generic message
  const attempts: Array<[string, () => Promise<{ text: string; model: string }>]> = []
  if (prov === 'mistral') attempts.push(['Mistral', callMistral])
  if (process.env.OPENAI_API_KEY) attempts.push(['OpenAI', callOpenAI])
  let answered = false
  for (const [label, call] of attempts) {
    try {
      const result = await call()
      aiText = result.text || aiText
      modelUsed = result.model
      answered = true
      break
    } catch (err) {
      logProviderError(label, err)
    }
  }
  if (!answered) throw new MassichatUnavailableError()
  const suggestions = extractFollowUps(aiText)

  // 6) detect workout proposal JSON
  const parsed = tryParseWorkoutProposal(aiText)
  let workoutProposal: { id: string; summary?: string; workoutData: any } | undefined

  if (parsed) {
    if (!db?.ai_workout_proposals?.create) {
      // If proposals table is missing, still return the text without requiring acceptance
      workoutProposal = undefined
    } else {
      const proposal = await db.ai_workout_proposals.create({
        data: {
          sessionId,
          userId: req.userId,
          status: 'pending',
          workoutData: parsed,
          aiReasoning: extractReasoning(aiText),
        },
      })
      workoutProposal = { id: proposal.id, summary: parsed.title || 'Proposed workout', workoutData: parsed }
    }
  }
  // Fallback: when a workout was asked for and the answer has none that can be read, one strict second attempt.
  // Not for other questions: nobody who asks about protein wants a workout with it.
  if (!workoutProposal && asksForWorkout(req.message)) {
    try {
      const jsonOnly = await requestWorkoutJson({
        provider: prov,
        modelUsed,
        system,
        userContext: userContext + kbContext,
        userMessage: req.message,
      })
      if (jsonOnly) {
        const proposal = await (prisma as any).ai_workout_proposals.create({
          data: {
            sessionId,
            userId: req.userId,
            status: 'pending',
            workoutData: jsonOnly,
            aiReasoning: extractReasoning(aiText),
          },
        })
        workoutProposal = { id: proposal.id, summary: jsonOnly.title || 'Proposed workout', workoutData: jsonOnly }
      }
    } catch {}
  }

  // 7) persist assistant message
  await db.ai_chat_messages.create({
    data: {
      sessionId,
      role: 'assistant',
      content: aiText,
      metadata: { model: modelUsed },
      aiProvider: modelUsed.startsWith('mistral') ? 'mistral' : 'openai',
    },
  })

  // 8) update session title on first turn
  if (!session.title) {
    await db.ai_chat_sessions.update({ where: { id: sessionId }, data: { title: req.message.slice(0, 60) } })
  }

  return {
    sessionId: sessionId!,
    message: aiText,
    ...(workoutProposal ? { workoutProposal } : {}),
    requiresAcceptance: Boolean(workoutProposal),
    ...(suggestions.length ? { suggestions } : {}),
  }
}

export class ProposalError extends Error {}

/**
 * Keep a proposed workout. For yourself it becomes a routine, ready to start: nothing is in the
 * log until it is done. A coach puts it in the session they are planning, or in the athlete's routines.
 */
export async function acceptWorkoutProposal(input: {
  proposalId: string
  userId: string
  workout?: ProposedWorkout | null
  athleteId?: string | null
  sessionId?: string | null
}): Promise<{ routineId: string | null }> {
  const athleteId = input.athleteId || input.userId
  const [proposal, allowed] = await Promise.all([
    // The proposal belongs to the person it is for, also when their coach asked for it
    prisma.ai_workout_proposals.findFirst({ where: { id: input.proposalId, userId: athleteId } }),
    athleteId === input.userId || isCoachOf(input.userId, athleteId),
  ])
  if (!proposal || !allowed) throw new ProposalError('This workout was not found')
  const routine = proposedRoutine(input.workout ?? (proposal.workoutData as ProposedWorkout))
  if (routine.exercises.length === 0) throw new ProposalError('Please add at least one exercise')

  const session = input.sessionId
    ? await prisma.workout_sessions.findFirst({ where: { id: input.sessionId, userId: athleteId, isComplete: false }, select: { id: true, date: true } })
    : null
  if (input.sessionId && !session) throw new ProposalError('This session is finished or was not found')

  // Two taps on the button must not add it twice
  const claimed = await prisma.ai_workout_proposals.updateMany({
    where: { id: proposal.id, status: 'pending' },
    data: { status: 'accepted', acceptedAt: new Date() },
  })
  if (claimed.count === 0) throw new ProposalError('This workout was already added')

  try {
    const ids = await exerciseIdsFor(routine.exercises.map((e) => NAME_PREFIX + e.name))
    if (session) {
      await addPlannedSets({ id: session.id, userId: athleteId, date: session.date }, input.userId, routine.exercises.map((e, i) => ({
        exerciseId: ids[i]!, sets: e.sets, reps: parseInt(e.reps, 10) || 0, rest: e.rest,
        notes: [/^\d+$/.test(e.reps) ? null : e.reps, e.notes].filter(Boolean).join('. ') || null,
      })))
      return { routineId: null }
    }
    const saved = await createWorkoutTemplate({
      name: routine.name,
      description: routine.description || null,
      createdBy: athleteId,
      tags: ['massichat'],
      exercises: routine.exercises.map((e, i) => ({
        exerciseId: ids[i]!, sets: e.sets, reps: e.reps, restTime: e.rest ? `${e.rest}s` : null, notes: e.notes,
      })),
    })
    return { routineId: saved.id }
  } catch (error) {
    await prisma.ai_workout_proposals.update({ where: { id: proposal.id }, data: { status: 'pending', acceptedAt: null } })
    throw error
  }
}

function tryParseWorkoutProposal(text: string): any | null {
  // Preferred: Look for a JSON block after explicit marker
  const marker = 'WORKOUT_PROPOSAL_JSON'
  const idx = text.indexOf(marker)
  if (idx !== -1) {
    const after = text.slice(idx + marker.length)
    const match = after.match(/```json[\s\S]*?```|\{[\s\S]*\}/)
    if (match) {
      const raw = match[0].replace(/```json|```/g, '').trim()
      try { return JSON.parse(raw) } catch {}
    }
  }

  // Fallback: any fenced JSON block in the message
  const fence = text.match(/```json\s*([\s\S]*?)\s*```/i)
  if (fence?.[1]) {
    try {
      const obj = JSON.parse(fence[1])
      if (isWorkoutShape(obj)) return obj
    } catch {}
  }

  // Last resort: first JSON-looking object in text
  const brace = text.match(/\{[\s\S]*\}/)
  if (brace) {
    try {
      const obj = JSON.parse(brace[0])
      if (isWorkoutShape(obj)) return obj
    } catch {}
  }

  return null
}

function isWorkoutShape(obj: any): boolean {
  return Boolean(
    obj && typeof obj === 'object' &&
    Array.isArray(obj.items) &&
    (obj.title || obj.description)
  )
}

async function requestWorkoutJson(args: {
  provider: Provider
  modelUsed: string
  system: string
  userContext: string
  userMessage: string
}): Promise<any | null> {
  const instruction = `Return ONLY a fenced JSON block (no prose) immediately after this line: WORKOUT_PROPOSAL_JSON\n\n\nThe JSON MUST have: {\n  "title": string,\n  "description": string,\n  "items": [{ "exerciseName": string, "sets": number, "reps": number, "restSeconds": number, "notes"?: string }]\n}\nNo additional text before or after the JSON.`

  const messages: Array<{ role: 'system' | 'user'; content: string }> = [
    { role: 'system', content: args.system },
    { role: 'system', content: args.userContext },
    { role: 'user', content: `${args.userMessage}\n\n${instruction}` },
  ]

  const client = args.provider === 'mistral' ? mistralClient() : openaiClient()
  const model = args.provider === 'mistral'
    ? (process.env.MISTRAL_MODEL || 'mistral-small-latest')
    : (args.modelUsed || 'gpt-4o-mini')

  const resp = await client.chat.completions.create({
    model,
    messages,
    temperature: 0.2,
    max_tokens: 700,
  })
  const txt = resp.choices[0]?.message?.content || ''
  const parsed = tryParseWorkoutProposal(txt)
  return parsed || null
}

function extractReasoning(text: string): string | undefined {
  // naive: everything before marker
  const marker = 'WORKOUT_PROPOSAL_JSON'
  const idx = text.indexOf(marker)
  if (idx === -1) return undefined
  return text.slice(0, idx).trim()
}

function extractFollowUps(text: string): string[] {
  // Look for a FOLLOW_UP_SUGGESTIONS: [ ... ] line
  const m = text.match(/FOLLOW_UP_SUGGESTIONS\s*:\s*\[(.*)\]/i)
  if (m && m[1]) {
    try {
      const arr = JSON.parse('[' + m[1] + ']')
      return Array.isArray(arr) ? arr.map((s) => String(s)).filter(Boolean).slice(0, 5) : []
    } catch {}
  }
  // Fallback: parse bullets at the end
  const lines = text.split(/\n+/).slice(-5)
  const hints = lines
    .map((l) => l.replace(/^[-•\*]\s*/, '').trim())
    .filter((l) => l && l.length <= 60)
  return hints.slice(0, 3)
}
