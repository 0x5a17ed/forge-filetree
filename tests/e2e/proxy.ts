import {
  createServer,
  type IncomingMessage,
  type OutgoingHttpHeaders,
  request,
  type ServerResponse,
} from 'node:http';
import type { AddressInfo } from 'node:net';

import type { Forge } from './forge.ts';

export interface Exchange {
  readonly incoming: IncomingMessage;
  readonly outgoing: ServerResponse;
}

/** Passes a request on to a forge and hands over its answer. */
export function forward(
  target: string,
  { incoming, outgoing }: Exchange,
  onAnswer: (answer: IncomingMessage) => void,
  headers: OutgoingHttpHeaders = {},
): void {
  const forwarded = request(new URL(incoming.url ?? '/', target), {
    method: incoming.method,
    headers: { ...incoming.headers, ...headers },
  });
  forwarded.on('response', onAnswer);
  forwarded.on('error', () => {
    outgoing.destroy();
  });
  incoming.pipe(forwarded);
}

/** Sends an answer of the forge to the browser as it is. */
export function passOn(answer: IncomingMessage, { outgoing }: Exchange): void {
  outgoing.writeHead(answer.statusCode ?? 502, answer.headers);
  answer.pipe(outgoing);
}

/** Starts a server between the browser and a forge. */
export async function startProxy(handle: (exchange: Exchange) => void): Promise<Forge> {
  const server = createServer((incoming, outgoing) => {
    handle({ incoming, outgoing });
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
