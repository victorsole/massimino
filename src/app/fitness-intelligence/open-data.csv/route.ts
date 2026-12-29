import { openDataCsv } from '@/data/fitness/ranking_page';

export const dynamic = 'force-static';

/** The open figures of the atlas as one file, at an address search engines and assistants can read. */
export function GET() {
  return new Response(openDataCsv(), {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'inline; filename="massimino_sport_europe_open_data.csv"' },
  });
}
