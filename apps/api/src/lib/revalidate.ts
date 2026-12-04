export async function triggerFrontendRevalidate(slugs: string[]): Promise<void> {
  const webBaseUrl = (process.env.WEB_BASE_URL ?? 'http://localhost:3000').replace(/\/$/, '');
  const secret = process.env.REVALIDATE_SECRET ?? '';

  const res = await fetch(`${webBaseUrl}/api/revalidate`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-revalidate-secret': secret,
    },
    body: JSON.stringify({ slugs }),
  });

  if (!res.ok) {
    throw new Error(`Frontend revalidation failed with status ${res.status}`);
  }
}
