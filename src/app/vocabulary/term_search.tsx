'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Search } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { plain } from '@/lib/vocabulary/words';

interface Word {
  list: string;
  id: string;
  label: string;
  other: string[];
}

export function TermSearch({ words, titles }: { words: Word[]; titles: Record<string, string> }) {
  const [query, setQuery] = useState('');
  const asked = plain(query);
  const names = useMemo(() => words.map((word) => ({ word, names: [word.label, ...word.other].map(plain) })), [words]);
  const found = useMemo(() => {
    if (asked.length < 2) return [];
    // The name itself, then names that start with it, then names that have it
    const place = (all: string[]) => Math.min(...all.map((n) => (n === asked ? 0 : n.startsWith(asked) ? 1 : n.includes(asked) ? 2 : 9)));
    return names.map(({ word, names: all }) => ({ word, at: place(all) })).filter((f) => f.at < 9).sort((a, b) => a.at - b.at).slice(0, 12);
  }, [asked, names]);

  return (
    <div className="mt-6 max-w-xl">
      <label className="relative block">
        <span className="sr-only">Search a term</span>
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Quads, RDL, drop set..." className="h-11 pl-9" />
      </label>
      <div aria-live="polite">
        {found.length > 0 && (
          <ul className="mt-2 rounded-xl border bg-card">
            {found.map(({ word }) => (
              <li key={`${word.list}/${word.id}`} className="border-b last:border-0">
                <Link href={`/vocabulary/${word.list}/${word.id}`} prefetch={false} className="flex min-h-11 items-center justify-between gap-3 px-4 py-2 hover:text-brand-primary">
                  <span className="font-medium">{word.label}</span>
                  <span className="text-xs text-muted-foreground">{titles[word.list]}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {asked.length > 1 && found.length === 0 && <p className="mt-3 text-sm text-muted-foreground">No term with that name.</p>}
      </div>
    </div>
  );
}
