import { RANKINGS, rankingPath } from '@/data/fitness/ranking_page';
import { PageLinks } from './page_links';

export function RankingLinks({ title, except }: { title: string; except?: string }) {
  const links = RANKINGS.filter((r) => r.layer.id !== except).map((r) => ({ href: rankingPath(r.layer.id), label: r.layer.label }));
  return <PageLinks id="rankings" title={title} links={links} />;
}
