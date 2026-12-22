/** Certificates sent by people who want to be trainers, stored as JSON in users.trainerCredentials. */
export interface TrainerCredential {
  providerId: string | null
  providerName: string | null
  country: string | null
  qualifications: string[]
  /** Path in the private storage bucket */
  filePath?: string
  /** Before 2026-12-22 files were written to public/; those links no longer work */
  credentialPath?: string
  submittedAt: string
  status: 'pending' | 'approved' | 'rejected'
  verifiedAt: string | null
  verifiedBy: string | null
  verificationNotes: string | null
}

export function parseCredentials(json: string | null | undefined): TrainerCredential[] {
  if (!json) return []
  try {
    const list = JSON.parse(json)
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}
