'use client'

import { useState } from 'react'
import type { ViolationType } from '@prisma/client'
import { Flag } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { notify } from '@/lib/notify'
import { REPORT_REASONS } from '@/lib/report_reasons'
import { save } from '@/lib/save'

interface Props {
  userId: string
  name: string
  /** The open conversation: its last messages go with the report */
  roomId?: string
  onBlocked: () => void
}

/** "Report or block", for wherever one person sees another. */
export function ReportOrBlock({ userId, name, roomId, onBlocked }: Props) {
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState<ViolationType | ''>('')
  const [details, setDetails] = useState('')
  const [alsoBlock, setAlsoBlock] = useState(true)
  const [busy, setBusy] = useState(false)

  const block = async (): Promise<boolean> => {
    const res = await fetch('/api/safety/blocks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId }),
    }).catch(() => null)
    const body = await res?.json().catch(() => null)
    if (!body?.success) {
      notify(`${name} could not be blocked. Please try again.`)
      return false
    }
    notify(
      body.data.paidPlan
        ? `${name} is blocked. You still pay for a plan with them: write to hello@beresol.eu to stop it.`
        : `${name} is blocked. You can change this in Settings.`,
      'success',
    )
    return true
  }

  const run = async (report: boolean, blocking: boolean) => {
    setBusy(true)
    const reported = !report || (await save('/api/safety/reports', 'POST', { userId, reason, details, roomId }))
    if (reported) {
      if (report) notify('Thank you. Our team will look at your report.', 'success')
      const blocked = blocking && (await block())
      setOpen(false)
      setReason('')
      setDetails('')
      if (blocked) onBlocked()
    }
    setBusy(false)
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="ghost" className="text-gray-600" aria-label="Report or block">
          <Flag className="h-4 w-4" aria-hidden="true" />
          {/* In a conversation the name needs the room on a phone */}
          <span className={roomId ? 'ml-2 hidden sm:inline' : 'ml-2'}>Report or block</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Report or block {name}</DialogTitle>
          <DialogDescription>{name} will not be told.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            void run(true, alsoBlock)
          }}
        >
          <div className="space-y-1">
            <Label htmlFor="report-reason">What is wrong?</Label>
            <select
              id="report-reason"
              required
              value={reason}
              onChange={(e) => setReason(e.target.value as ViolationType)}
              className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm"
            >
              <option value="" disabled>Choose a reason</option>
              {Object.entries(REPORT_REASONS).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="report-details">What happened? (optional)</Label>
            <Textarea id="report-details" maxLength={2000} value={details} onChange={(e) => setDetails(e.target.value)} />
            {roomId && <p className="text-sm text-gray-600">The last messages of this conversation go with your report.</p>}
          </div>
          <div className="flex items-center gap-2">
            <Checkbox id="also-block" checked={alsoBlock} onCheckedChange={(v) => setAlsoBlock(v === true)} />
            <Label htmlFor="also-block">Also block {name}</Label>
          </div>
          <Button type="submit" className="w-full" disabled={busy || !reason}>Send report</Button>
        </form>
        <div className="space-y-3 border-t pt-4">
          <p className="text-sm text-gray-600">
            If you block {name}, you will not see or message each other. Coaching, teams and meetings between you end.
          </p>
          <Button variant="outline" className="w-full" disabled={busy} onClick={() => void run(false, true)}>
            Block without reporting
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
