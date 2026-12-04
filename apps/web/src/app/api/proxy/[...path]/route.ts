import type { NextRequest } from 'next/server';

async function handleProxy(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
): Promise<Response> {
  const { path } = await context.params;
  const firstSegment = path[0];
  if (firstSegment !== 'admin' && firstSegment !== 'auth') {
    return new Response(JSON.stringify({ error: 'Forbidden proxy target' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const apiBase = (process.env.API_BASE_URL ?? 'http://localhost:4000').replace(/\/$/, '');
  const targetUrl = new URL(`${apiBase}/api/${path.join('/')}`);
  targetUrl.search = request.nextUrl.search;

  const headers = new Headers();
  const cookie = request.headers.get('cookie');
  if (cookie) headers.set('cookie', cookie);
  const contentType = request.headers.get('content-type');
  if (contentType) headers.set('content-type', contentType);

  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
  const body = hasBody ? await request.arrayBuffer() : undefined;

  let upstream: Response;
  try {
    upstream = await fetch(targetUrl.toString(), {
      method: request.method,
      headers,
      body,
      redirect: 'manual',
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Upstream fetch failed';
    return new Response(
      JSON.stringify({
        error: `Backend unreachable at ${apiBase} (check Vercel API_BASE_URL): ${msg}`,
      }),
      { status: 502, headers: { 'Content-Type': 'application/json' } }
    );
  }

  const responseHeaders = new Headers();
  const upstreamType = upstream.headers.get('content-type');
  if (upstreamType) responseHeaders.set('content-type', upstreamType);

  const setCookies = upstream.headers.getSetCookie?.() ?? [];
  for (const sc of setCookies) {
    responseHeaders.append('set-cookie', sc);
  }

  return new Response(upstream.body, {
    status: upstream.status,
    headers: responseHeaders,
  });
}

export const GET = handleProxy;
export const POST = handleProxy;
export const PUT = handleProxy;
export const PATCH = handleProxy;
export const DELETE = handleProxy;
