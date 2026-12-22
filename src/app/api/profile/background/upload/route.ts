import { fail, withAuth } from '@/lib/api';
import { NextResponse } from 'next/server';
import { IMAGE_TYPES, storePublicUpload, UploadError } from '@/services/storage/uploads';

export const POST = withAuth(async ({ session }, request) => {
  const file = (await request.formData()).get('file');
  if (!(file instanceof File)) return fail('VALIDATION_ERROR', 'Please choose a file.', 400);
  try {
    const url = await storePublicUpload(`backgrounds/${session.user.id}`, file, [...IMAGE_TYPES, 'video/mp4']);
    return NextResponse.json({ success: true, url });
  } catch (error) {
    if (error instanceof UploadError) return fail('VALIDATION_ERROR', error.message, 400);
    console.error('Failed to upload background image:', error);
    return fail('INTERNAL', 'We could not save this file. Please try again.', 500);
  }
});
