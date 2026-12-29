import Link from 'next/link';
import { COUNTRIES, countryPath } from '@/data/fitness/country_page';

export function CountryLinks({ title, except }: { title: string; except?: string }) {
  return (
    <nav aria-labelledby="countries" className="mt-12">
      <h2 id="countries" className="font-display text-xl font-bold tracking-tight text-brand-primary">{title}</h2>
      <ul className="mt-4 flex flex-wrap gap-2">
        {COUNTRIES.filter((c) => c.iso_code !== except).map((c) => (
          <li key={c.iso_code}>
            <Link href={countryPath(c)} prefetch={false} className="inline-flex min-h-11 items-center rounded-full border bg-card px-4 text-sm font-medium hover:border-brand-primary">
              {c.name}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
