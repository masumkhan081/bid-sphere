import { NextResponse, type NextRequest } from 'next/server';
import { getServerEnv } from '@/lib/env';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const HOP_BY_HOP_REQUEST_HEADERS = new Set([
  'connection',
  'content-length',
  'host',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
]);
const HOP_BY_HOP_RESPONSE_HEADERS = new Set([
  'connection',
  'content-encoding',
  'content-length',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'set-cookie',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
]);

function isSameOriginCsrfSafe(req: NextRequest): boolean {
  if (SAFE_METHODS.has(req.method.toUpperCase())) return true;

  const secFetchSite = req.headers.get('sec-fetch-site');
  if (secFetchSite === 'cross-site') return false;

  const requestHost = req.headers.get('x-forwarded-host') ?? req.headers.get('host');
  const origin = req.headers.get('origin');
  if (origin && requestHost) {
    try {
      if (new URL(origin).host !== requestHost) return false;
    } catch {
      return false;
    }
  }

  const referer = req.headers.get('referer');
  if (!origin && referer && requestHost) {
    try {
      if (new URL(referer).host !== requestHost) return false;
    } catch {
      return false;
    }
  }

  return true;
}

async function handleProxy(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> },
): Promise<NextResponse> {
  if (!isSameOriginCsrfSafe(req)) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'auth.csrf_origin_mismatch',
          message: 'Cross-site request blocked',
        },
      },
      { status: 403, headers: { 'Cache-Control': 'private, no-store, max-age=0' } },
    );
  }

  const { path } = await context.params;
  const env = getServerEnv();
  const baseUrl = env.API_INTERNAL_URL.replace(/\/+$/, '');
  const targetPath = path.join('/');
  const targetUrl = `${baseUrl}/api/${targetPath}${req.nextUrl.search}`;

  const headers = new Headers();
  req.headers.forEach((value, key) => {
    if (!HOP_BY_HOP_REQUEST_HEADERS.has(key.toLowerCase())) {
      headers.set(key, value);
    }
  });

  const method = req.method.toUpperCase();
  const hasBody = method !== 'GET' && method !== 'HEAD';
  const body = hasBody ? await req.arrayBuffer() : undefined;

  let backendRes: Response;
  try {
    backendRes = await fetch(targetUrl, {
      method,
      headers,
      ...(body !== undefined && body.byteLength > 0 ? { body } : {}),
      cache: 'no-store',
      redirect: 'manual',
    });
  } catch {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'transport.upstream_unavailable',
          message: 'Unable to reach API server',
        },
      },
      { status: 502, headers: { 'Cache-Control': 'private, no-store, max-age=0' } },
    );
  }

  const outHeaders = new Headers();
  backendRes.headers.forEach((value, key) => {
    if (!HOP_BY_HOP_RESPONSE_HEADERS.has(key.toLowerCase())) {
      outHeaders.set(key, value);
    }
  });

  // Preserve every Set-Cookie header individually (both auction_at and auction_rt).
  const setCookies =
    typeof backendRes.headers.getSetCookie === 'function'
      ? backendRes.headers.getSetCookie()
      : [];
  for (const cookie of setCookies) {
    outHeaders.append('set-cookie', cookie);
  }

  const isAuthOrMutation =
    targetPath.startsWith('auth/') || targetPath === 'auth' || !SAFE_METHODS.has(method);
  if (isAuthOrMutation) {
    outHeaders.set('Cache-Control', 'private, no-store, max-age=0');
    outHeaders.set('Pragma', 'no-cache');
    outHeaders.set('Vary', 'Cookie');
  }

  if (backendRes.status === 204 || backendRes.status === 205 || backendRes.status === 304) {
    return new NextResponse(null, {
      status: backendRes.status,
      headers: outHeaders,
    });
  }

  const resBody = await backendRes.arrayBuffer();
  return new NextResponse(resBody, {
    status: backendRes.status,
    headers: outHeaders,
  });
}

export const GET = handleProxy;
export const POST = handleProxy;
export const PUT = handleProxy;
export const PATCH = handleProxy;
export const DELETE = handleProxy;
export const OPTIONS = handleProxy;
export const HEAD = handleProxy;
