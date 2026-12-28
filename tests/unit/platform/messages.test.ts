import { describe, expect, it } from 'vitest';
import { eduOrigin } from '../../../src/platform/launcher';
import { isOwnSender, parseMessage, ReadAuditReplySchema } from '../../../src/platform/messages';

describe('messages', () => {
  it('accepts known messages only', () => {
    for (const good of [{ type: 'open-planner' }, { type: 'read-audit', replace: false }]) {
      expect(parseMessage(good)).toEqual(good);
    }
    const extra = { type: 'read-audit', replace: false, url: 'x' };
    for (const bad of [null, 'open-planner', {}, { type: 'x' }, { type: 'read-audit' }, extra]) {
      expect(parseMessage(bad)).toBeNull();
    }
  });

  it('rejects senders from other extensions and pages', () => {
    expect(isOwnSender({ id: 'abc' }, 'abc')).toBe(true);
    expect(isOwnSender({ id: 'other' }, 'abc')).toBe(false);
    expect(isOwnSender({}, 'abc')).toBe(false);
  });

  it('requires a reason with a failed read', () => {
    const failed = (errors: string[]) =>
      ReadAuditReplySchema.safeParse({ status: 'failed', errors });
    expect(failed([]).success).toBe(false);
    expect(failed(['No audit here.']).success).toBe(true);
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
