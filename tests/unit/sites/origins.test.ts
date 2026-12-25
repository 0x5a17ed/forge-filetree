import { describe, expect, it } from 'vitest';

import { describeOrigin, parseForgeAddress, toOriginPattern } from '../../../src/sites/origins';

describe('toOriginPattern', () => {
  it('covers the host without its port', () => {
    expect(toOriginPattern('http://localhost:3000/dev/demo')).toBe('http://localhost/*');
    expect(toOriginPattern('https://git.example.org/a?b#c')).toBe('https://git.example.org/*');
  });

  it.each(['', 'about:blank', 'file:///etc/passwd', 'chrome://extensions', 'nonsense'])(
    'rejects %j',
    (url) => {
      expect(toOriginPattern(url)).toBeUndefined();
    },
  );
});

describe('parseForgeAddress', () => {
  it.each([
    ['git.example.org', 'https://git.example.org/*'],
    ['  git.example.org/dev/demo ', 'https://git.example.org/*'],
    ['http://192.168.1.10:3000', 'http://192.168.1.10/*'],
    ['HTTPS://Git.Example.org', 'https://git.example.org/*'],
    ['localhost:3000', 'https://localhost/*'],
  ])('understands %j', (input, expected) => {
    expect(parseForgeAddress(input)).toBe(expected);
  });

  it.each(['', '   ', 'two words', 'ftp://example.org'])('rejects %j', (input) => {
    expect(parseForgeAddress(input)).toBeUndefined();
  });
});

describe('describeOrigin', () => {
  it('only mentions the unusual scheme', () => {
    expect(describeOrigin('https://codeberg.org/*')).toBe('codeberg.org');
    expect(describeOrigin('http://localhost/*')).toBe('http://localhost');
  });
});
