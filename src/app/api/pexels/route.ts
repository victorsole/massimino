import { NextRequest, NextResponse } from 'next/server';
import { PexelsError, searchPhotos } from '@/services/media/pexels';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  try {
    return NextResponse.json(
      await searchPhotos({
        query: searchParams.get('query') || 'fitness',
        perPage: Math.min(Number(searchParams.get('per_page')) || 10, 30),
        page: Number(searchParams.get('page')) || 1,
      })
    );
  } catch (error) {
    if (error instanceof PexelsError) return NextResponse.json({ error: error.message }, { status: error.status });
    return NextResponse.json({ error: 'Failed to fetch from Pexels' }, { status: 500 });
  }
}
