import crypto from 'node:crypto';
import { revalidatePath, revalidateTag } from 'next/cache';
import { NextResponse, type NextRequest } from 'next/server';
import { revalidatePayloadSchema } from '@portfolio/shared';

export async function POST(request: NextRequest) {
  const expectedSecret = process.env.REVALIDATE_SECRET ?? '';
  const providedSecret = request.headers.get('x-revalidate-secret') ?? '';

  if (
    !expectedSecret ||
    providedSecret.length !== expectedSecret.length ||
    !crypto.timingSafeEqual(Buffer.from(providedSecret), Buffer.from(expectedSecret))
  ) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  const parsed = revalidatePayloadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid payload' }, { status: 400 });
  }

  // The public manifest is cached under this tag; without it, a saved portrait
  // or newly published project can take the full 5-minute window to appear.
  revalidateTag('public-manifest');
  revalidatePath('/');
  revalidatePath('/writing');
  revalidatePath('/writing/rss.xml');
  revalidatePath('/sitemap.xml');
  for (const slug of parsed.data.slugs) {
    revalidatePath(`/projects/${slug}`);
  }
  for (const path of parsed.data.paths) {
    revalidatePath(path);
  }
  for (const tag of parsed.data.tags) {
    revalidateTag(tag);
  }

  return NextResponse.json({ revalidated: true });
}
