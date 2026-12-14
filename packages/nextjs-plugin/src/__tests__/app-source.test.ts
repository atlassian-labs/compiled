/**
 * @jest-environment node
 */

import fs from 'fs';
import os from 'os';
import path from 'path';

import { canHoldAppSource, isAppSource, resolveSourceDirectories } from '../app-source';

describe('isAppSource', () => {
  const sourceDirectories = ['/project/src', '/repository/packages/ui/src'];

  it.each([
    ['/project/src/components/Card.tsx', true],
    ['/project/src/utils.ts', true],
    ['/project/src/legacy/widget.jsx', true],
    ['/project/src/legacy/widget.js', true],
    ['/project/src/app/clusters/[id]/(tabs)/page.tsx', true],
    ['/repository/packages/ui/src/Button.tsx', true],
  ])('takes %s', (file, expected) => {
    expect(isAppSource(file, sourceDirectories)).toBe(expected);
  });

  it.each([
    ['a file outside the source directories', '/project/tools/plugin/index.ts'],
    ['a file in a directory that only starts like one', '/project/srcs/Card.tsx'],
    ['a file in another package', '/repository/packages/api/src/handler.ts'],
    ['a test', '/project/src/components/Card.test.tsx'],
    ['a spec', '/project/src/components/Card.spec.ts'],
    ['a type declaration', '/project/src/types/styles.d.ts'],
    ['a file in a tests directory', '/project/src/components/__tests__/Card.tsx'],
    ['a file in a mocks directory', '/project/src/services/__mocks__/client.ts'],
    ['a file in a snapshots directory', '/project/src/__snapshots__/Card.tsx'],
    ['a file in a package', '/project/src/vendor/node_modules/pkg/Card.tsx'],
    ['a stylesheet', '/project/src/app/globals.css'],
    ['a module with another extension', '/project/src/config.mjs'],
    ['a source directory itself', '/project/src'],
  ])('leaves out %s', (_description, file) => {
    expect(isAppSource(file, sourceDirectories)).toBe(false);
  });

  it('takes a file in a source directory that is itself named like an excluded one', () => {
    expect(
      isAppSource('/project/__tests__/fixtures/Card.tsx', ['/project/__tests__/fixtures'])
    ).toBe(true);
  });

  it('takes nothing when there are no source directories', () => {
    expect(isAppSource('/project/src/components/Card.tsx', [])).toBe(false);
  });
});

describe('canHoldAppSource', () => {
  it.each([
    ['components', true],
    ['(tabs)', true],
    ['_lib', true],
    ['node_modules', false],
    ['__tests__', false],
    ['__mocks__', false],
    ['__snapshots__', false],
  ])('%s: %s', (directoryName, expected) => {
    expect(canHoldAppSource(directoryName)).toBe(expected);
  });
});

describe('resolveSourceDirectories', () => {
  let workspace: string;

  beforeEach(() => {
    workspace = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'compiled-css-app-source-')));
    fs.mkdirSync(path.join(workspace, 'apps/web/src'), { recursive: true });
    fs.mkdirSync(path.join(workspace, 'packages/ui/src'), { recursive: true });
  });

  afterEach(() => {
    fs.rmSync(workspace, { recursive: true, force: true });
  });

  const project = () => path.join(workspace, 'apps/web');

  it('takes a path from the project directory', () => {
    expect(resolveSourceDirectories(project(), { sourceDirectories: ['src', './src/'] })).toEqual([
      path.join(workspace, 'apps/web/src'),
      path.join(workspace, 'apps/web/src'),
    ]);
  });

  it('takes a path that leads outside the project directory', () => {
    expect(
      resolveSourceDirectories(project(), { sourceDirectories: ['../../packages/ui/src'] })
    ).toEqual([path.join(workspace, 'packages/ui/src')]);
  });

  it('takes an absolute path as it is', () => {
    const absolute = path.join(workspace, 'packages/ui/src');

    expect(resolveSourceDirectories(project(), { sourceDirectories: [absolute] })).toEqual([
      absolute,
    ]);
  });

  it('follows a symlink to where the directory really is, which is where Turbopack says its files are', () => {
    fs.symlinkSync(path.join(workspace, 'packages/ui/src'), path.join(workspace, 'apps/web/ui'));

    expect(resolveSourceDirectories(project(), { sourceDirectories: ['ui'] })).toEqual([
      path.join(workspace, 'packages/ui/src'),
    ]);
  });

  it('keeps the path of a directory that does not exist', () => {
    expect(resolveSourceDirectories(project(), { sourceDirectories: ['missing'] })).toEqual([
      path.join(workspace, 'apps/web/missing'),
    ]);
  });

  it('returns nothing for no directories', () => {
    expect(resolveSourceDirectories(project(), { sourceDirectories: [] })).toEqual([]);
  });
});
