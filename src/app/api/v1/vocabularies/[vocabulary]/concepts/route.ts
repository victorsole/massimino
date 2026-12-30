// GET /api/v1/vocabularies/{vocabulary}/concepts
import { allowParams, nextPageToken, notFound, publicRoute, readPage, textParam } from '@/lib/public-api/http';
import { listConcepts } from '@/lib/public-api/vocabulary';

export const dynamic = 'force-dynamic';
export { OPTIONS } from '@/lib/public-api/http';

export const GET = publicRoute<{ vocabulary: string }>((req, { params }) => {
  allowParams(req, ['name']);
  const page = readPage(req);
  const found = listConcepts(params.vocabulary, page, textParam(req, 'name'));
  if (!found) return notFound('VOCABULARY_NOT_FOUND', 'There is no vocabulary with this identifier.', { vocabulary: params.vocabulary });
  return { concepts: found.items, next_page_token: nextPageToken(req, page, found.items.length, found.total), total_size: found.total };
});
