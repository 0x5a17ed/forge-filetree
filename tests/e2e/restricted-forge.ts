import { createServer, request } from 'node:http';
import type { AddressInfo } from 'node:net';

import type { Forge } from './forge.ts';

/**
 * Puts a gatekeeper in front of a forge that answers requests for the list of files with an
 * unrelated page. Public forges do this to keep crawlers busy.
 */
export async function restrictForge(target: string): Promise<Forge> {
  const server = createServer((incoming, outgoing) => {
    if (incoming.url?.includes('/tree-list/')) {
      outgoing.writeHead(200, { 'Content-Type': 'text/html' });
      outgoing.end('<!doctype html><title>Unrelated page</title>');
      return;
    }

    const { method, headers } = incoming;
    const forwarded = request(new URL(incoming.url ?? '/', target), { method, headers });
    forwarded.on('response', (answer) => {
      outgoing.writeHead(answer.statusCode ?? 502, answer.headers);
      answer.pipe(outgoing);
    });
    forwarded.on('error', () => {
      outgoing.destroy();
    });
    incoming.pipe(forwarded);
  });
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', resolve);
  });

  return {
    url: `http://localhost:${(server.address() as AddressInfo).port}`,
    stop: () =>
      new Promise((resolve) => {
        server.close(() => {
          resolve();
        });
        server.closeAllConnections();
      }),
  };
}
