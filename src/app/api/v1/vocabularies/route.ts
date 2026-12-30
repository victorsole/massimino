// GET /api/v1/vocabularies
import { allowParams, nextPageToken, publicRoute, readPage } from '@/lib/public-api/http';
import { listVocabularies } from '@/lib/public-api/vocabulary';

export const dynamic = 'force-dynamic';
export { OPTIONS } from '@/lib/public-api/http';

export const GET = publicRoute((req) => {
  allowParams(req, []);
  const page = readPage(req);
  const { total, items } = listVocabularies(page);
  return { vocabularies: items, next_page_token: nextPageToken(req, page, items.length, total), total_size: total };
});
