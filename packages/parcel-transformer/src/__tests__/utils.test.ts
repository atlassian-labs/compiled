/** @jest-environment node */
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

import { createDefaultResolver } from '../utils';

describe('Parcel default code resolution', () => {
  let directory: string;

  beforeEach(() => {
    directory = realpathSync(mkdtempSync(join(tmpdir(), 'compiled-parcel-resolver-')));
  });

  afterEach(() => {
    rmSync(directory, { recursive: true, force: true });
  });

  it.each(['.js', '.jsx', '.ts', '.tsx'])('resolves extensionless %s imports', (extension) => {
    const filename = join(directory, `styles${extension}`);
    writeFileSync(filename, 'export const color = "red";');
    const resolver = createDefaultResolver({});

    expect(resolver.resolveSync(join(directory, 'entry.js'), './styles')).toBe(filename);
  });

  it('honors explicitly configured extensions', () => {
    const filename = join(directory, 'styles.custom');
    writeFileSync(filename, 'export const color = "red";');
    writeFileSync(join(directory, 'styles.js'), 'export const color = "blue";');
    const resolver = createDefaultResolver({ extensions: ['.custom'] });

    expect(resolver.resolveSync(join(directory, 'entry.js'), './styles')).toBe(filename);
  });

  it('preserves resolve.extensions overrides without requiring a filesystem override', () => {
    const filename = join(directory, 'styles.custom');
    writeFileSync(filename, 'export const color = "red";');
    const resolver = createDefaultResolver({
      extensions: ['.js'],
      resolve: { extensions: ['.custom'] },
    });

    expect(resolver.resolveSync(join(directory, 'entry.js'), './styles')).toBe(filename);
  });
});
