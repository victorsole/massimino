export interface Photo {
  id: number;
  alt: string;
  photographer: string;
  src: { original: string; large2x: string; large: string; medium: string };
}

interface Search {
  query: string;
  perPage?: number;
  page?: number;
  /** How long an answer is kept. */
  seconds?: number;
  timeout?: number;
}

export class PexelsError extends Error {
  constructor(public status: number) {
    super('Pexels API error');
  }
}

/** Landscape photos. Without a key there are none, and pages show their own pictures. */
export async function searchPhotos({ query, perPage = 10, page = 1, seconds = 3600, timeout = 10000 }: Search): Promise<{ photos: Photo[]; total_results: number }> {
  const key = process.env.PEXELS_API_KEY;
  if (!key) return { photos: [], total_results: 0 };
  const res = await fetch(
    `https://api.pexels.com/v1/search?query=${encodeURIComponent(query)}&per_page=${perPage}&page=${page}&orientation=landscape`,
    { headers: { Authorization: key }, next: { revalidate: seconds }, signal: AbortSignal.timeout(timeout) }
  );
  if (!res.ok) throw new PexelsError(res.status);
  const data = await res.json();
  return {
    photos: data.photos.map((photo: any) => ({
      id: photo.id,
      alt: photo.alt || query,
      photographer: photo.photographer,
      src: { original: photo.src.original, large2x: photo.src.large2x, large: photo.src.large, medium: photo.src.medium },
    })),
    total_results: data.total_results,
  };
}
