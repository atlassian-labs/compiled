import fs from 'fs';
import path from 'path';

// The lockfile names Next.js looks for when it picks a project's root.
const LOCKFILE_NAMES = [
  'yarn.lock',
  'package-lock.json',
  'pnpm-lock.yaml',
  'bun.lock',
  'bun.lockb',
];

// The install state file that Yarn, npm and pnpm each write into node_modules when an install
// finishes.
const INSTALL_RECORD_NAMES = ['.yarn-state.yml', '.package-lock.json', '.modules.yaml'];

export interface InstalledPackages {
  /** The node_modules directories the project's packages can be in, nearest first. */
  directories: string[];
  /**
   * Lockfiles and install state files, which change when the installed packages change. Empty when
   * the project has neither.
   */
  records: string[];
}

/**
 * Whether a directory is the root of a repository: it has a `.git` directory, or the `.git` file of
 * a worktree. A submodule has a `.git` file too, but it is not treated as a root, because its
 * packages can be installed in the repository around it.
 */
function isRepositoryRoot(directory: string): boolean {
  const git = path.join(directory, '.git');
  const stats = fs.statSync(git, { throwIfNoEntry: false });
  if (!stats) return false;
  if (stats.isDirectory()) return true;

  const gitDirectory = /^gitdir: (.+?)[\r\n]*$/.exec(fs.readFileSync(git, 'utf8'))?.[1];

  return (
    gitDirectory !== undefined &&
    fs.existsSync(path.join(path.resolve(directory, gitDirectory), 'commondir'))
  );
}

/**
 * Finds the node_modules directories a project's packages can be in, and the files that change when
 * those packages change.
 *
 * A package can be in the project's own node_modules, or hoisted to one further up in a monorepo.
 * Which one depends on the package manager and on the directory Next.js picks as the root, so this
 * walks up to the repository root and includes every node_modules on the way. An extra directory
 * does no harm. A missing one would leave a package's styles out of the stylesheet.
 */
export function findInstalledPackages(projectDirectory: string): InstalledPackages {
  const directories: string[] = [];
  const records: string[] = [];
  const existing = (directory: string, names: string[]) =>
    names.map((name) => path.join(directory, name)).filter((file) => fs.existsSync(file));

  for (let directory = path.resolve(projectDirectory); ; directory = path.dirname(directory)) {
    records.push(...existing(directory, LOCKFILE_NAMES));

    const nodeModules = path.join(directory, 'node_modules');
    if (fs.existsSync(nodeModules)) {
      directories.push(nodeModules);
      records.push(...existing(nodeModules, INSTALL_RECORD_NAMES));
    }

    if (isRepositoryRoot(directory) || directory === path.dirname(directory))
      return { directories, records };
  }
}
