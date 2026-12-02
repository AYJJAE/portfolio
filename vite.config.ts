import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { processUltronRequest } from './server/ultronCore';

/**
 * Mounts the exact same secure server-side `/api/ultron` endpoint during local `vite` dev
 * so Ultron works seamlessly in development without exposing any API keys to the client.
 */
function ultronDevApiPlugin(): Plugin {
  return {
    name: 'ultron-dev-api',
    configureServer(server) {
      const env = loadEnv(server.config.mode, process.cwd(), '');
      if (env.GEMINI_API_KEY && !process.env.GEMINI_API_KEY) {
        process.env.GEMINI_API_KEY = env.GEMINI_API_KEY;
      }
      if (env.OPENAI_API_KEY && !process.env.OPENAI_API_KEY) {
        process.env.OPENAI_API_KEY = env.OPENAI_API_KEY;
      }
      if (env.GROQ_API_KEY && !process.env.GROQ_API_KEY) {
        process.env.GROQ_API_KEY = env.GROQ_API_KEY;
      }
      if (env.ULTRON_MODEL && !process.env.ULTRON_MODEL) {
        process.env.ULTRON_MODEL = env.ULTRON_MODEL;
      }

      server.middlewares.use('/api/ultron', (req, res, next) => {
        if (req.method !== 'POST') {
          if (req.method === 'OPTIONS') {
            res.statusCode = 204;
            res.end();
            return;
          }
          next();
          return;
        }

        const chunks: Buffer[] = [];
        let totalBytes = 0;
        const MAX_BODY = 16 * 1024;

        req.on('data', (chunk: Buffer) => {
          totalBytes += chunk.length;
          if (totalBytes <= MAX_BODY) chunks.push(chunk);
        });

        req.on('end', async () => {
          res.setHeader('Content-Type', 'application/json');
          res.setHeader('Cache-Control', 'no-store');
          if (totalBytes > MAX_BODY) {
            res.statusCode = 413;
            res.end(JSON.stringify({ error: 'Payload too large.' }));
            return;
          }

          let parsed: unknown = null;
          try {
            parsed = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
          } catch {
            res.statusCode = 400;
            res.end(JSON.stringify({ error: 'Malformed JSON body.' }));
            return;
          }

          const ip = req.socket.remoteAddress || '127.0.0.1';
          try {
            const result = await processUltronRequest(parsed, ip);
            res.statusCode = result.status;
            res.end(JSON.stringify(result.body));
          } catch {
            res.statusCode = 500;
            res.end(JSON.stringify({ error: 'Internal neural processing fault.' }));
          }
        });
      });
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), ultronDevApiPlugin()],
});
