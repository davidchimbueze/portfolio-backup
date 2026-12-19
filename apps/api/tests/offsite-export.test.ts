import { describe, expect, it } from 'vitest';
import {
  exportFolderName,
  foldersToPrune,
  opaqueBundleName,
  pickLatestPerRepo,
  readableBundleName,
} from '../src/lib/offsite-export.js';

const row = (projectId: string, day: number) => ({
  projectId,
  createdAt: new Date(2026, 0, day),
});

describe('monthly export selection', () => {
  it('keeps the newest row per project', () => {
    const rows = [row('a', 3), row('a', 2), row('b', 1), row('a', 1)];
    expect(pickLatestPerRepo(rows, 1).map((r) => `${r.projectId}${r.createdAt.getDate()}`)).toEqual([
      'a3',
      'b1',
    ]);
  });

  it('keeps more than one row per project when asked', () => {
    const rows = [row('a', 3), row('a', 2), row('b', 1)];
    expect(pickLatestPerRepo(rows, 2)).toHaveLength(3);
  });

  it('names folders by UTC month', () => {
    expect(exportFolderName(new Date('2026-12-09T23:59:00Z'))).toBe('2026-12');
    expect(exportFolderName(new Date('2027-01-01T00:00:00Z'))).toBe('2027-01');
  });

  it('uses neutral bundle names so bucket listings hide repository names', () => {
    expect(opaqueBundleName(0)).toBe('01.bundle.age');
    expect(opaqueBundleName(9)).toBe('10.bundle.age');
  });

  it('produces readable, collision-safe bundle names from project slugs', () => {
    expect(readableBundleName('nairapulse-ai', '913fdc9e-eff1-4bd7-93ee-f0ef60979368')).toBe(
      'nairapulse-ai.bundle.age'
    );
    expect(readableBundleName('nairapulse-ai', '913fdc9e-eff1-4bd7-93ee-f0ef60979368', true)).toBe(
      'nairapulse-ai-913fdc9e.bundle.age'
    );
  });
});

describe('bucket folder retention', () => {
  it('prunes all but the newest six months and never the current folder', () => {
    const folders = [
      '2026-12',
      '2026-11',
      '2026-10',
      '2026-09',
      '2026-08',
      '2026-07',
      '2026-06',
      '2026-05',
    ];
    expect(foldersToPrune(folders, 6, '2026-12')).toEqual(['2026-06', '2026-05']);
  });

  it('keeps the current folder even when it is older than the window', () => {
    expect(foldersToPrune(['2026-12', '2026-11', '2026-10'], 1, '2026-10')).toEqual(['2026-11']);
  });

  it('ignores names that are not month folders', () => {
    expect(foldersToPrune(['2026-12', 'notes', '2026-13', '2026-1'], 6, '2026-12')).toEqual([]);
  });
});
