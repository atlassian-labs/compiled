/**
 * @jest-environment node
 */

import fs from 'fs';
import os from 'os';
import path from 'path';

import { findInstalledPackages } from '../installed-packages';

describe('findInstalledPackages', () => {
  let repository: string;

  beforeEach(() => {
    repository = fs.realpathSync(
      fs.mkdtempSync(path.join(os.tmpdir(), 'compiled-css-installed-packages-'))
    );
    // The search stops at a repository root, which keeps other files on this machine out of the
    // test.
    fs.mkdirSync(path.join(repository, '.git'));
  });

  afterEach(() => {
    fs.rmSync(repository, { recursive: true, force: true });
  });

  function write(files: Record<string, string>) {
    for (const [name, contents] of Object.entries(files)) {
      const file = path.join(repository, name);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, contents);
    }
  }

  const touch = (...names: string[]) => write(Object.fromEntries(names.map((name) => [name, ''])));
  const inRepository = (...names: string[]) => names.map((name) => path.join(repository, name));

  it('finds nothing in a project with no packages installed', () => {
    expect(findInstalledPackages(repository)).toEqual({ directories: [], records: [] });
  });

  it('finds node_modules without a record when nothing says what is installed', () => {
    touch('node_modules/pkg/index.js');

    expect(findInstalledPackages(repository)).toEqual({
      directories: inRepository('node_modules'),
      records: [],
    });
  });

  it.each([
    ['Yarn', 'yarn.lock', 'node_modules/.yarn-state.yml'],
    ['npm', 'package-lock.json', 'node_modules/.package-lock.json'],
    ['pnpm', 'pnpm-lock.yaml', 'node_modules/.modules.yaml'],
  ])(
    'finds the lockfile and the install record that %s writes',
    (_packageManager, lockfile, installRecord) => {
      touch(lockfile, installRecord);

      expect(findInstalledPackages(repository)).toEqual({
        directories: inRepository('node_modules'),
        records: inRepository(lockfile, installRecord),
      });
    }
  );

  it('finds a lockfile when the packages have not been installed yet', () => {
    touch('bun.lock');

    expect(findInstalledPackages(repository)).toEqual({
      directories: [],
      records: inRepository('bun.lock'),
    });
  });

  describe('in a monorepo', () => {
    it('finds the packages hoisted above the project, nearest first', () => {
      touch(
        'yarn.lock',
        'node_modules/.yarn-state.yml',
        'apps/node_modules/pkg/index.js',
        'apps/web/node_modules/pkg/index.js',
        'apps/docs/node_modules/pkg/index.js'
      );

      expect(findInstalledPackages(path.join(repository, 'apps/web'))).toEqual({
        directories: inRepository('apps/web/node_modules', 'apps/node_modules', 'node_modules'),
        records: inRepository('yarn.lock', 'node_modules/.yarn-state.yml'),
      });
    });

    // Next.js warns about a lockfile like this and still uses a root further up. Stopping here
    // would leave out the styles of every package hoisted to the top.
    it('looks past a lockfile left in the project', () => {
      touch('yarn.lock', 'node_modules/pkg/index.js', 'apps/web/package-lock.json');

      expect(findInstalledPackages(path.join(repository, 'apps/web'))).toEqual({
        directories: inRepository('node_modules'),
        records: inRepository('apps/web/package-lock.json', 'yarn.lock'),
      });
    });
  });

  describe('at the top of the repository', () => {
    it('stops, so packages installed above it are not searched', () => {
      touch(
        'node_modules/pkg/index.js',
        'yarn.lock',
        'checkout/.git/HEAD',
        'checkout/node_modules/pkg/index.js'
      );

      expect(findInstalledPackages(path.join(repository, 'checkout'))).toEqual({
        directories: inRepository('checkout/node_modules'),
        records: [],
      });
    });

    it('stops at a worktree, which has a .git file that points at its own git directory', () => {
      write({
        'node_modules/pkg/index.js': '',
        '.git/worktrees/feature/commondir': '../..',
        'worktrees/feature/.git': `gitdir: ${path.join(repository, '.git/worktrees/feature')}\n`,
        'worktrees/feature/node_modules/pkg/index.js': '',
      });

      expect(findInstalledPackages(path.join(repository, 'worktrees/feature'))).toEqual({
        directories: inRepository('worktrees/feature/node_modules'),
        records: [],
      });
    });

    it('carries on past a submodule, whose packages can be installed in the repository around it', () => {
      write({
        'yarn.lock': '',
        'node_modules/pkg/index.js': '',
        '.git/modules/app/HEAD': 'ref: refs/heads/main\n',
        'app/.git': 'gitdir: ../.git/modules/app\n',
      });

      expect(findInstalledPackages(path.join(repository, 'app'))).toEqual({
        directories: inRepository('node_modules'),
        records: inRepository('yarn.lock'),
      });
    });
  });
});
