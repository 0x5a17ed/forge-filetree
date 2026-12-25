import type { RequestFailure } from '../forge/client';

const FAILURE_TEXTS: Readonly<Record<RequestFailure, string>> = {
  offline: 'The forge did not respond. Check your connection.',
  denied: 'You need to sign in to see these files.',
  missing: 'You do not have access to these files, or they no longer exist.',
  server: 'The forge reported an internal error.',
  unexpected: 'The forge sent a page that the file tree does not understand.',
};

export const describeFailure = (failure: RequestFailure): string => FAILURE_TEXTS[failure];
