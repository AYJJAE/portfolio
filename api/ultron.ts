import { processUltronRequest } from '../server/ultronCore.js';

interface MinimalRequest {
  method?: string;
  body?: unknown;
  headers: Record<string, string | string[] | undefined>;
  socket?: { remoteAddress?: string };
}

interface MinimalResponse {
  status: (code: number) => MinimalResponse;
  setHeader: (key: string, value: string) => void;
  json: (data: unknown) => void;
}

/**
 * Vercel Serverless Function endpoint: POST /api/ultron
 * Keeps all LLM API keys strictly server-side with rate limiting and input validation.
 */
export default async function handler(req: MinimalRequest, res: MinimalResponse): Promise<void> {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed. Use POST.' });
    return;
  }

  const forwarded = req.headers['x-forwarded-for'];
  const clientIp = Array.isArray(forwarded)
    ? forwarded[0]
    : typeof forwarded === 'string'
      ? forwarded.split(',')[0].trim()
      : req.socket?.remoteAddress || 'unknown';

  const result = await processUltronRequest(req.body, clientIp);
  res.status(result.status).json(result.body);
}
