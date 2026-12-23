import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT_THEME, THEMES } from '../../src/lib/themes';
import {
  validateEmail,
  validatePassword,
  validateProgressEntry,
  validateTaskInput,
  validateUsername
} from '../../src/lib/rules/validation';

describe('Themes & Validation Rules (Spec §10, §14)', () => {
  it('defines all six exact themes without blue, violet, or purple primary colors', () => {
    expect(THEMES).toHaveLength(6);
    expect(DEFAULT_THEME).toBe('white');

    const expected = new Map([
      ['neon-developer', ['#0B0F0C', '#E8F5EC', '#39FF88', '#D4FF3F']],
      ['white', ['#FFFFFF', '#1C1917', '#047857', '#B45309']],
      ['amber-charcoal', ['#1D1B19', '#F7F1E6', '#F5A524', '#E76F2E']],
      ['sage-forest', ['#F1F4EE', '#1F2A22', '#2F5D3A', '#8AA67E']],
      ['terracotta', ['#FBF3EE', '#3A241C', '#A8472B', '#D9895B']],
      ['monochrome', ['#FAFAFA', '#111111', '#111111', '#6B6B6B']]
    ]);

    for (const t of THEMES) {
      expect(expected.get(t.id)).toEqual([t.bg, t.text, t.primary, t.secondary]);
    }

    const css = fs.readFileSync(path.resolve(__dirname, '../../src/styles/themes.css'), 'utf8');
    for (const t of THEMES) {
      expect(css).toContain(`[data-theme='${t.id}']`);
    }
  });

  it('validates Unicode/emoji usernames, emails, passwords, and task entries', () => {
    expect(validateUsername('  ')).toBeTruthy();
    expect(validateUsername('தமிழ்_User ✨')).toBeNull();
    expect(validateEmail('bad-email')).toBeTruthy();
    expect(validateEmail('drt@example.com')).toBeNull();
    expect(validatePassword('short')).toBeTruthy();
    expect(validatePassword('StrongPass123')).toBeNull();
    expect(validateProgressEntry(-1)).toBeTruthy();
    expect(validateProgressEntry(0)).toBeNull();
    expect(validateTaskInput('', 'checkbox', 1, [])).toBeTruthy();
    expect(validateTaskInput('Study', 'target_time', 0, [])).toBeTruthy();
    expect(validateTaskInput('Study', 'target_time', 60, ['Step 1'])).toBeNull();
  });
});
