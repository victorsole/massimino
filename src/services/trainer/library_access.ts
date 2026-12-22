/** The exercise library is shared by everyone, so only a verified trainer or an administrator changes it. */
export function mayEditLibrary(user: { role?: string; trainerVerified?: boolean }): boolean {
  return user.role === 'ADMIN' || (user.role === 'TRAINER' && user.trainerVerified === true)
}
