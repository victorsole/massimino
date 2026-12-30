// GET /api/v1/vocabularies/{vocabulary}
import { allowParams, notFound, publicRoute } from '@/lib/public-api/http';
import { getVocabulary } from '@/lib/public-api/vocabulary';

export const dynamic = 'force-dynamic';
export { OPTIONS } from '@/lib/public-api/http';

export const GET = publicRoute<{ vocabulary: string }>((req, { params }) => {
  allowParams(req, []);
  return getVocabulary(params.vocabulary) ?? notFound('VOCABULARY_NOT_FOUND', 'There is no vocabulary with this identifier.', { vocabulary: params.vocabulary });
});
