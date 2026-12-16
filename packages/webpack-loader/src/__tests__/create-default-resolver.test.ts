/** @jest-environment node */
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

import { createDefaultResolver as createParcelResolver } from '../../../parcel-transformer/src/utils';
import { createDefaultResolver } from '../create-default-resolver';

describe('default code resolution', () => {
  let directory: string;

  beforeEach(() => {
    directory = realpathSync(mkdtempSync(join(tmpdir(), 'compiled-resolver-')));
  });

  afterEach(() => {
    rmSync(directory, { recursive: true, force: true });
  });

  it.each(['.js', '.jsx', '.ts', '.tsx'])(
    'resolves extensionless %s imports in webpack and Parcel',
    (extension) => {
      const filename = join(directory, `styles${extension}`);
      writeFileSync(filename, 'export const color = "red";');
      const resolvers = [
        createDefaultResolver({ resolveOptions: {}, webpackResolveOptions: undefined }),
        createParcelResolver({}),
      ];

      for (const resolver of resolvers) {
        expect(resolver.resolveSync(join(directory, 'entry.js'), './styles')).toBe(filename);
      }
    }
  );

  it('honors explicitly configured extensions', () => {
    const filename = join(directory, 'styles.custom');
    writeFileSync(filename, 'export const color = "red";');
    writeFileSync(join(directory, 'styles.js'), 'export const color = "blue";');
    const resolvers = [
      createDefaultResolver({
        extensions: ['.custom'],
        resolveOptions: {},
        webpackResolveOptions: { extensions: ['.js'] },
      }),
      createParcelResolver({ extensions: ['.custom'] }),
    ];

    for (const resolver of resolvers) {
      expect(resolver.resolveSync(join(directory, 'entry.js'), './styles')).toBe(filename);
    }
  });

  it('preserves resolve.extensions overrides', () => {
    const filename = join(directory, 'styles.custom');
    writeFileSync(filename, 'export const color = "red";');
    const resolvers = [
      createDefaultResolver({
        extensions: ['.js'],
        resolveOptions: { extensions: ['.custom'] },
        webpackResolveOptions: undefined,
      }),
      createParcelResolver({ extensions: ['.js'], resolve: { extensions: ['.custom'] } }),
      createDefaultResolver({
        resolveOptions: {},
        webpackResolveOptions: { extensions: ['.custom'] },
      }),
    ];

    for (const resolver of resolvers) {
      expect(resolver.resolveSync(join(directory, 'entry.js'), './styles')).toBe(filename);
    }
  });
});
