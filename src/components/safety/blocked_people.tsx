'use client'

import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { notify } from '@/lib/notify'
import { save } from '@/lib/save'

/** The people someone blocked, for the settings pages. */
export function BlockedPeople() {
  const [people, setPeople] = useState<{ id: string; name: string }[] | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    fetch('/api/safety/blocks', { cache: 'no-store' })
      .then((res) => res.json())
      .then((body) => (body.success ? setPeople(body.data) : setFailed(true)))
      .catch(() => setFailed(true))
  }, [])

  const unblock = async (person: { id: string; name: string }) => {
    if (!(await save('/api/safety/blocks', 'DELETE', { userId: person.id }))) return
    setPeople((list) => list?.filter((p) => p.id !== person.id) ?? null)
    notify(`${person.name} is no longer blocked.`, 'success')
  }

  return (
    <div>
      <h3 className="text-sm font-medium text-gray-900">Blocked people</h3>
      {failed ? (
        <p className="mt-1 text-sm text-gray-600">The list could not be loaded. Please open this page again.</p>
      ) : !people?.length ? (
        <p className="mt-1 text-sm text-gray-600">{people ? 'You have not blocked anyone.' : 'Loading...'}</p>
      ) : (
        <ul className="mt-2 divide-y">
          {people.map((person) => (
            <li key={person.id} className="flex items-center justify-between gap-3 py-2">
              <span className="min-w-0 truncate text-sm text-gray-900">{person.name}</span>
              <Button size="sm" variant="outline" aria-label={`Unblock ${person.name}`} onClick={() => void unblock(person)}>Unblock</Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
