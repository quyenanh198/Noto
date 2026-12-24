import { describe, expect, it } from 'vitest';
import { excerpt, greeting, timeAgo } from './HomeView';

describe('excerpt', () => {
  it('skips front matter and headings', () => {
    expect(excerpt('---\ntags: [a]\n---\n# Title\n\nFirst line.\nSecond.')).toBe('First line.');
  });
  it('drops markdown punctuation but keeps words', () => {
    expect(excerpt('- [ ] Call **Lan** about [[Work/Plan|the plan]] and [docs](https://x.y)')).toBe('Call Lan about the plan and docs');
    expect(excerpt('Ghi chú tiếng Việt: snake_case 2 * 3')).toBe('Ghi chú tiếng Việt: snake_case 2 * 3');
  });
  it('is empty for a note without prose', () => {
    expect(excerpt('# Only a title\n\n---\n')).toBe('');
  });
});

describe('timeAgo', () => {
  const now = new Date(2026, 11, 24, 12).getTime();
  const min = 60_000;
  it('gets coarser with age', () => {
    expect(timeAgo(now - 10_000, now)).toBe('just now');
    expect(timeAgo(now - 5 * min, now)).toBe('5 minutes ago');
    expect(timeAgo(now - 3 * 60 * min, now)).toBe('3 hours ago');
    expect(timeAgo(now - 24 * 60 * min, now)).toBe('yesterday');
    expect(timeAgo(now - 30 * 24 * 60 * min, now)).toBe('Nov 24, 2026');
  });
  it('treats a clock slightly ahead as now', () => {
    expect(timeAgo(now + 5 * min, now)).toBe('just now');
  });
});

it('greets by the hour', () => {
  expect([3, 8, 14, 21].map(greeting)).toEqual(['Good night', 'Good morning', 'Good afternoon', 'Good evening']);
});
