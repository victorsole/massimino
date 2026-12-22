'use client'

import { useRouter } from 'next/navigation'
import { ReportOrBlock } from './report_or_block'

/** On a trainer's page, which is no longer there once the trainer is blocked. */
export function ReportTrainer({ userId, name }: { userId: string; name: string }) {
  const router = useRouter()
  return (
    <div className="flex justify-center">
      <ReportOrBlock userId={userId} name={name} onBlocked={() => router.push('/massiminos')} />
    </div>
  )
}
