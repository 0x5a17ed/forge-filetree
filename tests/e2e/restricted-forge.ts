import type { Forge } from './forge.ts';
import { forward, passOn, startProxy } from './proxy.ts';

/**
 * Puts a gatekeeper in front of a forge that answers requests for the list of files with an
 * unrelated page. Public forges do this to keep crawlers busy.
 */
export const restrictForge = (target: string): Promise<Forge> =>
  startProxy((exchange) => {
    if (exchange.incoming.url?.includes('/tree-list/')) {
      exchange.outgoing.writeHead(200, { 'Content-Type': 'text/html' });
      exchange.outgoing.end('<!doctype html><title>Unrelated page</title>');
      return;
    }
    forward(target, exchange, (answer) => {
      passOn(answer, exchange);
    });
  });
