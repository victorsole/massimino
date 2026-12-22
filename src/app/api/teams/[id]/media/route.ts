// src/app/api/teams/[id]/media/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/core';
import { TeamService } from '@/services/teams/team_service';
import { IMAGE_TYPES, storePublicUpload, UploadError, VIDEO_TYPES } from '@/services/storage/uploads';

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await getServerSession(authOptions);
    const { id: team_id } = await params;
    if (!session?.user?.id) return NextResponse.json({ success: false, error: 'Authentication required' }, { status: 401 });

    // RBAC: trainer/admin only and must manage the team
    const team = await TeamService.getById(team_id);
    if (!team) return NextResponse.json({ success: false, error: 'Team not found' }, { status: 404 });
    const role = (session.user as any).role;
    const can_manage = role === 'ADMIN' || TeamService.canManage(team, session.user.id);
    if (!can_manage) return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });

    const content_type = request.headers.get('content-type') || '';
    if (!content_type.includes('multipart/form-data')) {
      return NextResponse.json({ success: false, error: 'Expected multipart/form-data' }, { status: 400 });
    }

    const form = await request.formData();
    const file = form.get('file') as File | null;
    const kind = String(form.get('type') || 'image'); // 'image' | 'video'
    if (!file) return NextResponse.json({ success: false, error: 'File is required' }, { status: 400 });

    const public_url = await storePublicUpload(`teams/${team_id}`, file, kind === 'video' ? VIDEO_TYPES : IMAGE_TYPES);

    // Add it to the gallery, keeping what is already there
    const settings = (team.aestheticSettings ?? {}) as Record<string, any>;
    await TeamService.update(team_id, {
      aestheticSettings: { ...settings, gallery: [...(settings.gallery ?? []), { type: kind, url: public_url }] } as any,
    });

    return NextResponse.json({ success: true, url: public_url, type: kind });
  } catch (error) {
    if (error instanceof UploadError) return NextResponse.json({ success: false, error: error.message }, { status: 400 });
    console.error('[Team Media Upload] error:', error);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}

