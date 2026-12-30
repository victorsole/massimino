// GET /api/v1/vocabularies/{vocabulary}/concepts/{concept}
import { allowParams, notFound, publicRoute } from '@/lib/public-api/http';
import { getConcept } from '@/lib/public-api/vocabulary';

export const dynamic = 'force-dynamic';
export { OPTIONS } from '@/lib/public-api/http';

export const GET = publicRoute<{ vocabulary: string; concept: string }>((req, { params }) => {
  allowParams(req, []);
  return getConcept(params.vocabulary, params.concept) ?? notFound('CONCEPT_NOT_FOUND', 'There is no concept with this identifier in this vocabulary.', { ...params });
});
