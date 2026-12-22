import fs from 'fs';
import path from 'path';

import {
  shorthandBuckets as utilsShorthandBuckets,
  type Depths as UtilsDepths,
} from '@compiled/utils';
import { expectTypeOf } from 'expect-type';

import { getShorthandDepth, shorthandBuckets } from '../shorthand';
import type { Depths } from '../types';

const collectFiles = (
  dir: string,
  predicate: (filePath: string) => boolean,
  skipDir?: (dirName: string) => boolean
): string[] => {
  const results: string[] = [];

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (skipDir?.(entry.name)) {
        continue;
      }
      results.push(...collectFiles(fullPath, predicate, skipDir));
    } else if (predicate(fullPath)) {
      results.push(fullPath);
    }
  }

  return results;
};

describe('runtime shorthand', () => {
  it('stays in sync with @compiled/utils shorthandBuckets and Depths', () => {
    expectTypeOf<Depths>().toEqualTypeOf<UtilsDepths>();
    expectTypeOf<typeof shorthandBuckets>().toEqualTypeOf<typeof utilsShorthandBuckets>();
    expect(shorthandBuckets).toEqual(utilsShorthandBuckets);
  });

  it('returns the expected depth for shorthand properties and null for non-shorthands', () => {
    for (const [property, depth] of Object.entries(utilsShorthandBuckets)) {
      expect(getShorthandDepth(property)).toBe(depth);
    }

    expect(getShorthandDepth('color')).toBeNull();
    expect(getShorthandDepth('border-top-color')).toBeNull();
    expect(getShorthandDepth('margin-top')).toBeNull();
  });

  it('does not reference @compiled/utils or @babel/* from non-test runtime sources or emitted declarations', () => {
    const leakPattern = /from\s+['"](?:@compiled\/utils|@babel\/)/;
    const srcDir = path.resolve(__dirname, '../..');
    const sourceFiles = collectFiles(
      srcDir,
      (file) => /\.(?:ts|tsx)$/.test(file) && !/\.test\.tsx?$/.test(file),
      (dirName) => dirName === '__tests__' || dirName === '__perf__' || dirName === '__fixtures__'
    );

    expect(sourceFiles.length).toBeGreaterThan(0);
    for (const file of sourceFiles) {
      expect(fs.readFileSync(file, 'utf8')).not.toMatch(leakPattern);
    }

    const distDir = path.resolve(__dirname, '../../../dist');
    if (process.env.CI || fs.existsSync(distDir)) {
      const dtsFiles = collectFiles(distDir, (file) => file.endsWith('.d.ts'));
      expect(dtsFiles.length).toBeGreaterThan(0);
      for (const file of dtsFiles) {
        expect(fs.readFileSync(file, 'utf8')).not.toMatch(leakPattern);
      }
    }
  });
});
