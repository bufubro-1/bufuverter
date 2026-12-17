import { expect, it } from 'vitest';
import pkg from '../../package.json';
import { CHANGELOG } from '../../src/i18n/changelog';

it('starts with notes for the version in package.json', () => {
  expect(CHANGELOG[0].version).toBe(pkg.version);
});

it('has every note in both languages', () => {
  for (const { version, notes } of CHANGELOG) {
    expect(notes.tr.length, version).toBeGreaterThan(0);
    expect(notes.en.length, version).toBe(notes.tr.length);
  }
});
