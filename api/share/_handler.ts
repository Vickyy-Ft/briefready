import type { VercelRequest, VercelResponse } from '@vercel/node';
import { handleShareApi } from '../_share.js';

/**
 * Adapter shared by every /api/share route. The route files exist so Vercel's
 * filesystem router maps nested paths explicitly; the handler itself parses the
 * original request URL and stays identical for create, portal and management.
 */
export async function shareHandler(
  request: VercelRequest,
  response: VercelResponse,
): Promise<void> {
  const forwarded = request.headers['x-forwarded-for'];
  const ip =
    (Array.isArray(forwarded) ? forwarded[0] : forwarded)
      ?.split(',')[0]
      ?.trim() ||
    request.socket.remoteAddress ||
    'unknown';

  const result = await handleShareApi({
    method: request.method ?? 'GET',
    path: request.url ?? '/api/share',
    headers: request.headers,
    body: request.body,
    ip,
  });

  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.status(result.status).json(result.body);
}
