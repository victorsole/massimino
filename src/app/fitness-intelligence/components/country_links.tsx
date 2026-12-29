import { COUNTRIES, countryPath } from '@/data/fitness/country_page';
import { PageLinks } from './page_links';

export function CountryLinks({ title, except }: { title: string; except?: string }) {
  const links = COUNTRIES.filter((c) => c.iso_code !== except).map((c) => ({ href: countryPath(c), label: c.name }));
  return <PageLinks id="countries" title={title} links={links} />;
}
