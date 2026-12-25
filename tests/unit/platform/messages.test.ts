import { describe, expect, it } from 'vitest';
import { eduOrigin } from '../../../src/platform/launcher';
import { isOwnSender, parseMessage, ReadAuditReplySchema } from '../../../src/platform/messages';

describe('messages', () => {
  it('accepts known messages only', () => {
    expect(parseMessage({ type: 'open-planner' })).toEqual({ type: 'open-planner' });
    for (const bad of [null, 'open-planner', {}, { type: 'x' }, { type: 'read-audit', url: 'x' }]) {
      expect(parseMessage(bad)).toBeNull();
    }
  });

  it('rejects senders from other extensions and pages', () => {
    expect(isOwnSender({ id: 'abc' }, 'abc')).toBe(true);
    expect(isOwnSender({ id: 'other' }, 'abc')).toBe(false);
    expect(isOwnSender({}, 'abc')).toBe(false);
  });

  it('requires a reason with a failed read', () => {
    expect(ReadAuditReplySchema.safeParse({ ok: false, errors: [] }).success).toBe(false);
  });
});

describe('eduOrigin', () => {
  it.each([
    ['https://degreeworks.example.edu/dashboard?x=1', 'https://degreeworks.example.edu/*'],
    ['https://dw.example.edu:8443/', 'https://dw.example.edu/*'],
    ['http://dw.example.edu/', null],
    ['https://example.edu.evil.com/', null],
    ['https://example.com/', null],
    ['chrome://settings', null],
    ['not a url', null],
    [undefined, null],
  ])('%s', (url, expected) => {
    expect(eduOrigin(url)).toBe(expected);
  });
});
