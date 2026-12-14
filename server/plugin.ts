import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin, ViteDevServer } from 'vite';
import { T } from '../src/text';
import { guard } from './guard';

/*
 * The back office inside the dev server (Tai 2026-12-12: everything in this project, one `npm run dev`).
 * The server modules load through Vite (TypeScript, edits picked up); the database stays open across loads.
 */

type Api = {
  handle(req: IncomingMessage, res: ServerResponse, ctx: unknown): Promise<boolean>;
  getContext(root: string): unknown;
};

export function backoffice(): Plugin {
  return {
    name: 'pisa-backoffice',
    configureServer(server: ViteDevServer) {
      server.middlewares.use((req, res, next) => {
        const url = req.url ?? '/';
        // before anything else answers: no database or docs served, the back office for this machine only (guard.ts)
        const stop = guard({
          method: req.method ?? 'GET',
          path: url,
          remote: req.socket.remoteAddress ?? '',
          headers: req.headers as Record<string, string | undefined>,
          allowLan: process.env.BACKOFFICE_LAN === '1',
        });
        if (stop) {
          res.statusCode = stop.status;
          res.setHeader('content-type', 'text/plain; charset=utf-8');
          return void res.end(stop.status === 403 && !url.startsWith('/api/') ? T.admin.lanOnly : stop.body);
        }
        if (url === '/admin' || url === '/admin/' || url.startsWith('/admin?')) req.url = '/admin.html' + url.replace(/^\/admin\/?/, '');
        if (!url.startsWith('/api/') && !url.startsWith('/uploads/')) return next();
        server
          .ssrLoadModule('/server/api.ts')
          .then(async (m) => {
            const api = m as Api;
            if (!(await api.handle(req, res, api.getContext(server.config.root)))) next();
          })
          .catch((e: unknown) => {
            server.config.logger.error(`[backoffice] ${e instanceof Error ? (e.stack ?? e.message) : String(e)}`);
            if (!res.headersSent) {
              res.statusCode = 500;
              res.setHeader('content-type', 'application/json; charset=utf-8');
            }
            res.end(JSON.stringify({ error: e instanceof Error ? e.message : String(e) }));
          });
      });
    },
  };
}
