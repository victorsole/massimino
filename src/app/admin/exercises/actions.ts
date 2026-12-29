// src/app/admin/exercises/actions.ts
"use server"

import { getServerSession } from 'next-auth'
import { authOptions } from '@/core'
import { revalidatePath } from 'next/cache'
import { getExerciseRepository } from '@/services/repository/exercises'
import { publishExercise, deleteExerciseDoc, getFirestoreExercise } from '@/core/integrations/firebase'
import { prisma } from '@/core/database'
import { watchExercises } from '@/services/search/page_news'

export async function createExerciseAction(formData: FormData) {
  const session = await getServerSession(authOptions)
  if (!session?.user || session.user.role !== 'ADMIN') throw new Error('Unauthorized')
  const repo = getExerciseRepository()

  const name = String(formData.get('name') || '').trim()
  const category = String(formData.get('category') || '').trim()
  const difficulty = String(formData.get('difficulty') || 'BEGINNER')
  const muscleGroups = String(formData.get('muscleGroups') || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  const equipment = String(formData.get('equipment') || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  const instructions = (formData.get('instructions') as string | null) || null
  const safetyNotes = (formData.get('safetyNotes') as string | null) || null
  const imageUrl = (formData.get('imageUrl') as string | null) || null
  const videoUrl = (formData.get('videoUrl') as string | null) || null
  const bodyPart = ((formData.get('bodyPart') as string) || '').trim() || null
  const movementPattern = ((formData.get('movementPattern') as string) || '').trim() || null
  const type = ((formData.get('type') as string) || '').trim() || null
  const tags = String(formData.get('tags') || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  const aliasNames = String(formData.get('aliasNames') || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  const curated = (() => {
    const v = formData.get('curated')
    return v != null ? (v === 'on' || v === 'true') : false
  })()

  if (!name || !category) throw new Error('Name and category are required')

  const created = await repo.create({
    name,
    category,
    muscleGroups,
    equipment,
    instructions,
    safetyNotes,
    imageUrl,
    videoUrl,
    difficulty,
    bodyPart,
    movementPattern,
    type,
    tags,
    aliasNames,
    curated,
  })

  try { await publishExercise(created) } catch {}
  revalidatePath('/admin/exercises')
}

// Browsers send Windows line breaks: without this an unchanged text looks changed
const unixLines = (text: string) => text.replace(/\r\n/g, '\n')

export async function updateExerciseAction(formData: FormData) {
  const session = await getServerSession(authOptions)
  if (!session?.user || session.user.role !== 'ADMIN') throw new Error('Unauthorized')
  const repo = getExerciseRepository()
  const id = String(formData.get('id') || '')
  if (!id) throw new Error('Missing id')
  const data: any = {}
  const mapFields = ['name','category','difficulty','instructions','safetyNotes','imageUrl','videoUrl'] as const
  mapFields.forEach((f) => {
    const v = formData.get(f)
    if (v === null) return
    const text = unixLines(String(v))
    data[f] = text || (f === 'name' || f === 'category' || f === 'difficulty' ? text : null)
  })
  const mg = formData.get('muscleGroups') as string | null
  if (mg != null) data.muscleGroups = mg.split(',').map(s=>s.trim()).filter(Boolean)
  const eq = formData.get('equipment') as string | null
  if (eq != null) data.equipment = eq.split(',').map(s=>s.trim()).filter(Boolean)
  const isActiveRaw = formData.get('isActive')
  if (isActiveRaw != null) data.isActive = isActiveRaw === 'on' || isActiveRaw === 'true'
  const bp = formData.get('bodyPart') as string | null
  if (bp != null) data.bodyPart = bp.trim() || null
  const mp = formData.get('movementPattern') as string | null
  if (mp != null) data.movementPattern = mp.trim() || null
  const typ = formData.get('type') as string | null
  if (typ != null) data.type = typ.trim() || null
  const tags = formData.get('tags') as string | null
  if (tags != null) data.tags = tags.split(',').map(s=>s.trim()).filter(Boolean)
  const alias = formData.get('aliasNames') as string | null
  if (alias != null) data.aliasNames = alias.split(',').map(s=>s.trim()).filter(Boolean)
  const curatedRaw = formData.get('curated')
  if (curatedRaw != null) data.curated = curatedRaw === 'on' || curatedRaw === 'true'

  const tell = await watchExercises([id])
  const updated = await repo.update(id, data)
  await tell()
  try { await publishExercise(updated) } catch {}
  revalidatePath('/admin/exercises')
}

export async function deleteExerciseAction(formData: FormData) {
  const session = await getServerSession(authOptions)
  if (!session?.user || session.user.role !== 'ADMIN') throw new Error('Unauthorized')
  const repo = getExerciseRepository()
  const id = String(formData.get('id') || '')
  if (!id) throw new Error('Missing id')
  const tell = await watchExercises([id])
  await repo.softDelete(id)
  await tell()
  try { await deleteExerciseDoc(id) } catch {}
  revalidatePath('/admin/exercises')
}

export async function syncExerciseFromFirestoreAction(formData: FormData) {
  const session = await getServerSession(authOptions)
  if (!session?.user || session.user.role !== 'ADMIN') throw new Error('Unauthorized')
  const id = String(formData.get('id') || '')
  if (!id) throw new Error('Missing id')
  const fsDoc = await getFirestoreExercise(id)
  if (!fsDoc) return
  const repo = getExerciseRepository()
  const updates: any = {}
  ;['name','category','difficulty','instructions','safetyNotes','imageUrl','videoUrl'].forEach((k)=>{
    if (fsDoc[k] != null) updates[k] = fsDoc[k]
  })
  if (Array.isArray(fsDoc.muscleGroups)) updates.muscleGroups = fsDoc.muscleGroups
  if (Array.isArray(fsDoc.equipment)) updates.equipment = fsDoc.equipment
  if (typeof fsDoc.isActive === 'boolean') updates.isActive = fsDoc.isActive
  const tell = await watchExercises([id])
  const updated = await repo.update(id, updates)
  await tell()
  try { await publishExercise(updated) } catch {}
  revalidatePath('/admin/exercises')
}

export async function bulkUpdateExercisesAction(formData: FormData) {
  const session = await getServerSession(authOptions)
  if (!session?.user || session.user.role !== 'ADMIN') throw new Error('Unauthorized')
  const repo = getExerciseRepository()

  const ids = formData.getAll('ids') as string[]
  const action = String(formData.get('bulkAction') || '')
  if (!ids.length || !action) return

  const tell = await watchExercises(ids)

  if (action === 'deactivate') {
    await repo.bulkSoftDelete(ids)
    try { for (const id of ids) { await deleteExerciseDoc(id) } } catch {}
  } else if (action === 'setDifficulty') {
    const difficulty = String(formData.get('difficulty') || '')
    if (difficulty) await repo.bulkUpdate(ids, { difficulty })
  } else if (action === 'setActive') {
    await repo.bulkUpdate(ids, { isActive: true })
  } else if (action === 'setCuratedTrue') {
    await repo.bulkUpdate(ids, { curated: true })
  } else if (action === 'setCuratedFalse') {
    await repo.bulkUpdate(ids, { curated: false })
  } else if (action === 'mergeToCanonical') {
    const canonicalId = String(formData.get('canonicalId') || '')
    if (canonicalId && ids.length) {
      // Merge names into aliasNames and deactivate duplicates
      const dups = await prisma.exercises.findMany({ where: { id: { in: ids.filter(i=>i!==canonicalId) } }, select: { id: true, name: true } })
      const canon = await prisma.exercises.findUnique({ where: { id: canonicalId }, select: { id: true, aliasNames: true } })
      if (canon) {
        const aliasSet = new Set<string>(canon.aliasNames || [])
        dups.forEach(d => aliasSet.add(d.name))
        await prisma.exercises.update({ where: { id: canonicalId }, data: { aliasNames: Array.from(aliasSet) } })
        await prisma.exercises.updateMany({ where: { id: { in: dups.map(d=>d.id) } }, data: { isActive: false, curated: false } })
      }
    }
  }
  await tell()

  revalidatePath('/admin/exercises')
}

export async function syncAllExercisesToFirestoreAction() {
  const session = await getServerSession(authOptions)
  if (!session?.user || session.user.role !== 'ADMIN') throw new Error('Unauthorized')
  const batchSize = 500
  let cursor: string | undefined
  // Stream in batches to avoid timeouts
  // Note: This will run within a single request; for very large datasets consider background jobs.
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const items = await prisma.exercises.findMany({
      orderBy: { id: 'asc' },
      ...(cursor ? { where: { id: { gt: cursor } } } : {}),
      take: batchSize,
    })
    if (!items.length) break
    for (const ex of items) {
      try {
        await publishExercise({
          id: ex.id,
          name: ex.name,
          category: ex.category,
          muscleGroups: ex.muscleGroups,
          equipment: ex.equipment,
          difficulty: ex.difficulty,
          instructions: ex.instructions,
          safetyNotes: ex.safetyNotes,
          imageUrl: ex.imageUrl,
          videoUrl: ex.videoUrl,
          isActive: ex.isActive,
          usageCount: ex.usageCount,
          lastUsed: ex.lastUsed,
        })
      } catch (e) {
        // continue on error
      }
    }
    const last = items[items.length - 1]
    if (!last) break
    cursor = last.id
    if (items.length < batchSize) break
  }
  revalidatePath('/admin/exercises')
}

export async function importExercisesCsvAction(formData: FormData) {
  const session = await getServerSession(authOptions)
  if (!session?.user || session.user.role !== 'ADMIN') throw new Error('Unauthorized')
  const repo = getExerciseRepository()

  // Prefer uploaded file over pasted text
  const file = formData.get('csvFile') as unknown as File | null
  let csvText = (formData.get('csvText') as string | null) || ''
  // An empty file field still arrives as a file, and would win over the pasted text
  if (file?.size) {
    const anyFile = file as any
    const hasArrayBuffer = anyFile && typeof anyFile.arrayBuffer === 'function'
    const buf = hasArrayBuffer ? Buffer.from(await anyFile.arrayBuffer()) : Buffer.from('')
    csvText = buf.toString('utf-8')
  }
  if (!csvText || csvText.trim().length === 0) {
    throw new Error('No CSV provided')
  }

  const { parse } = await import('csv-parse/sync')
  const rows = parse(unixLines(csvText), { columns: true, skip_empty_lines: true }) as any[]

  const normalizeDifficulty = (d: string) => {
    const n = (d || '').trim().toUpperCase()
    return ['BEGINNER','INTERMEDIATE','ADVANCED'].includes(n) ? n : 'BEGINNER'
  }
  const parseList = (s?: string) => (s || '')
    .split(',')
    .map(x => x.trim())
    .filter(Boolean)

  const names = rows.map((row) => (row.name || row.Exercise || '').trim()).filter(Boolean)
  const known = await prisma.exercises.findMany({ where: { name: { in: names } }, select: { id: true, name: true } })
  const idOf = new Map(known.map(({ id, name }) => [name, id]))
  const tell = await watchExercises([...idOf.values()])

  let imported = 0, updated = 0, failed = 0
  for (const row of rows) {
    try {
      // Accept both our script schema and the public CSV
      const name = (row.name || row.Exercise || '').trim()
      if (!name) { failed++; continue }
      const category = (row.category || row['Primary Exercise Classification'] || 'Other').trim()
      const muscleGroups = parseList(
        row.muscleGroups || [
          row['Target Muscle Group '],
          row['Prime Mover Muscle'],
          row['Secondary Muscle'],
          row['Tertiary Muscle'],
        ].filter(Boolean).join(',')
      )
      const equipment = parseList(
        row.equipment || [
          row['Primary Equipment '],
          row['Secondary Equipment'],
        ].filter(Boolean).join(',')
      )
      const instructions = (row.instructions || row['In-Depth YouTube Explanation'] || '').trim() || null
      const videoUrl = (row.videoUrl || row['Short YouTube Demonstration'] || '').trim() || null
      const imageUrl = (row.imageUrl || '').trim() || null
      const difficulty = normalizeDifficulty(row.difficulty || row['Difficulty Level'] || 'BEGINNER')
      const safetyNotes = (row.safetyNotes || row['Posture'] || '').trim() || null

      const data: any = { name, category, muscleGroups, equipment, instructions, videoUrl, imageUrl, difficulty, safetyNotes, isActive: true }
      // For an exercise we already have, what the file leaves out stays as it is
      const given = Object.fromEntries(Object.entries({
        ...data,
        category: row.category || row['Primary Exercise Classification'] ? category : null,
        difficulty: row.difficulty || row['Difficulty Level'] ? difficulty : null,
      }).filter(([, value]) => value !== null && !(Array.isArray(value) && !value.length)))
      const id = idOf.get(name)
      const upserted = id ? await repo.update(id, given) : await repo.create(data)
      idOf.set(name, upserted.id)
      if (id) updated++
      else imported++

      try {
        await publishExercise({
          id: upserted.id,
          name: upserted.name,
          category: upserted.category,
          muscleGroups: upserted.muscleGroups,
          equipment: upserted.equipment,
          difficulty: upserted.difficulty,
          instructions: upserted.instructions,
          safetyNotes: upserted.safetyNotes,
          imageUrl: upserted.imageUrl,
          videoUrl: upserted.videoUrl,
          isActive: upserted.isActive,
          usageCount: upserted.usageCount,
          lastUsed: upserted.lastUsed,
        })
      } catch {}
    } catch (error) {
      console.error('Exercise import: row skipped', error)
      failed++
    }
  }
  await tell()
  revalidatePath('/admin/exercises')
}
