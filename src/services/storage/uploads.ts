import crypto from 'crypto'
import { getSupabaseAdmin } from '@/lib/supabase'

/**
 * User uploads, in Supabase Storage. Never write to public/: the disk is read-only on
 * Vercel, and anything in public/ is served to everyone.
 */
const PUBLIC_BUCKET = 'user-media'
const PRIVATE_BUCKET = 'credentials'

// Vercel refuses request bodies above 4.5 MB before they reach the app
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024
export const MAX_UPLOAD_LABEL = '4 MB'

const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'application/pdf': 'pdf',
}

export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
export const VIDEO_TYPES = ['video/mp4', 'video/webm']
export const DOCUMENT_TYPES = ['application/pdf', 'image/jpeg', 'image/png']

/** An upload refused for a reason the user can act on; the message is safe to show. */
export class UploadError extends Error {}

/** The first bytes must match the declared type, which the browser (or an attacker) chooses. */
function contentMatches(buffer: Buffer, type: string): boolean {
  const ascii = (from: number, to: number) => buffer.subarray(from, to).toString('latin1')
  switch (type) {
    case 'image/jpeg': return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff
    case 'image/png': return ascii(1, 4) === 'PNG'
    case 'image/webp': return ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP'
    case 'application/pdf': return ascii(0, 5) === '%PDF-'
    case 'video/mp4': return ascii(4, 8) === 'ftyp'
    case 'video/webm': return buffer.readUInt32BE(0) === 0x1a45dfa3
    default: return false
  }
}

async function readUpload(file: File, allowedTypes: string[]) {
  const type = file.type === 'image/jpg' ? 'image/jpeg' : file.type
  if (!allowedTypes.includes(type)) {
    const names = allowedTypes.map((t) => EXTENSIONS[t]!.toUpperCase()).join(', ')
    throw new UploadError(`This file type is not accepted. Use ${names}.`)
  }
  if (file.size > MAX_UPLOAD_BYTES) throw new UploadError(`This file is too large. The limit is ${MAX_UPLOAD_LABEL}.`)
  const buffer = Buffer.from(await file.arrayBuffer())
  if (buffer.length < 16 || !contentMatches(buffer, type)) {
    throw new UploadError('This file is damaged or is not what its name says.')
  }
  return { buffer, type }
}

async function store(bucket: string, isPublic: boolean, folder: string, file: File, allowedTypes: string[]) {
  const { buffer, type } = await readUpload(file, allowedTypes)
  const filePath = `${folder}/${crypto.randomUUID()}.${EXTENSIONS[type]}`
  let storage
  try {
    storage = getSupabaseAdmin().storage
  } catch (error) {
    console.error('Uploads are not configured:', error)
    throw new UploadError('Uploads are not available right now. Please try again later.')
  }
  const upload = () => storage.from(bucket).upload(filePath, buffer, { contentType: type })
  let { error } = await upload()
  if (error && /bucket not found/i.test(error.message)) {
    await storage.createBucket(bucket, { public: isPublic })
    ;({ error } = await upload())
  }
  if (error) {
    console.error(`Upload to ${bucket} failed:`, error.message)
    throw new UploadError('We could not save this file. Please try again.')
  }
  return { filePath, storage }
}

/** Avatars, backgrounds, team galleries. Returns the public URL. */
export async function storePublicUpload(folder: string, file: File, allowedTypes = IMAGE_TYPES): Promise<string> {
  const { filePath, storage } = await store(PUBLIC_BUCKET, true, folder, file, allowedTypes)
  return storage.from(PUBLIC_BUCKET).getPublicUrl(filePath).data.publicUrl
}

/** Certificates. Returns a storage path that only privateUploadUrl() can open. */
export async function storePrivateUpload(folder: string, file: File): Promise<string> {
  return (await store(PRIVATE_BUCKET, false, folder, file, DOCUMENT_TYPES)).filePath
}

/** A link to a private file that works for one minute. */
export async function privateUploadUrl(filePath: string): Promise<string | null> {
  const { data } = await getSupabaseAdmin().storage.from(PRIVATE_BUCKET).createSignedUrl(filePath, 60)
  return data?.signedUrl ?? null
}

export async function deletePrivateUpload(filePath: string): Promise<void> {
  await getSupabaseAdmin().storage.from(PRIVATE_BUCKET).remove([filePath])
}

/** Remove every file a person uploaded for themselves: certificates, avatars, backgrounds, media. */
export async function deleteUserUploads(userId: string): Promise<void> {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return // nothing can have been stored
  const storage = getSupabaseAdmin().storage
  const folders: [string, string][] = [
    [PRIVATE_BUCKET, userId],
    ...['avatars', 'backgrounds', 'media'].map((kind): [string, string] => [PUBLIC_BUCKET, `${kind}/${userId}`]),
  ]
  for (const [bucket, folder] of folders) {
    const { data, error } = await storage.from(bucket).list(folder, { limit: 1000 })
    if (error && !/not found/i.test(error.message)) throw new Error(`Could not list uploads: ${error.message}`)
    if (!data?.length) continue
    const removed = await storage.from(bucket).remove(data.map((file) => `${folder}/${file.name}`))
    if (removed.error) throw new Error(`Could not delete uploads: ${removed.error.message}`)
  }
}
