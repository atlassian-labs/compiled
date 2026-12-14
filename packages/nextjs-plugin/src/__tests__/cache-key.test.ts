/**
 * @jest-environment node
 */

import fs from 'fs';
import os from 'os';
import path from 'path';

import { cacheKey } from '../cache-key';

describe('cacheKey', () => {
  let repository: string;
  let plugin: string;

  function write(files: Record<string, string>) {
    for (const [name, contents] of Object.entries(files)) {
      const file = path.join(repository, name);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, contents);
    }
  }

  beforeEach(() => {
    repository = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'compiled-css-cache-key-')));
    plugin = path.join(repository, 'tools/plugin');

    write({
      // A `.git` directory stops the plugin's search for installed packages at this folder.
      '.git/HEAD': 'ref: refs/heads/main\n',
      'yarn.lock': '"@compiled/babel-plugin@npm:3.0.4":\n',
      'node_modules/.yarn-state.yml': '"@compiled/babel-plugin@npm:3.0.4":\n',
      'tools/plugin/index.ts': 'export const answer = 1;\n',
      'tools/plugin/transform-loader.ts': 'export default function loader() {}\n',
      'tools/plugin/transform-loader.test.ts': 'it("works", () => {});\n',
      'tools/plugin/README.md': '# The plugin\n',
    });
  });

  afterEach(() => {
    fs.rmSync(repository, { recursive: true, force: true });
  });

  it('is the same for as long as nothing the loaders run as changes', () => {
    expect(cacheKey(plugin)).toMatch(/^[0-9a-f]{64}$/);
    expect(cacheKey(plugin)).toBe(cacheKey(plugin));
  });

  it.each([
    [
      "a file of the plugin's code changes",
      { 'tools/plugin/transform-loader.ts': 'export default function loader(a) {}\n' },
    ],
    [
      "a file is added to the plugin's code",
      { 'tools/plugin/style-sheet-loader.ts': 'export default 1;\n' },
    ],
    ['the lockfile changes', { 'yarn.lock': '"@compiled/babel-plugin@npm:3.0.5":\n' }],
    [
      'the packages are installed again',
      { 'node_modules/.yarn-state.yml': '"@compiled/babel-plugin@npm:3.0.5":\n' },
    ],
  ])('changes when %s', (_description, files) => {
    const before = cacheKey(plugin);

    write(files);

    expect(cacheKey(plugin)).not.toBe(before);
  });

  it("changes when a file of the plugin's code is renamed", () => {
    const before = cacheKey(plugin);

    fs.renameSync(path.join(plugin, 'transform-loader.ts'), path.join(plugin, 'loader.ts'));

    expect(cacheKey(plugin)).not.toBe(before);
  });

  it("changes when a file of the plugin's code is deleted", () => {
    const before = cacheKey(plugin);

    fs.rmSync(path.join(plugin, 'transform-loader.ts'));

    expect(cacheKey(plugin)).not.toBe(before);
  });

  // The loaders never run these files, so a change to one should not invalidate the cache.
  it.each([
    ['a test', { 'tools/plugin/transform-loader.test.ts': 'it("still works", () => {});\n' }],
    ['a new test', { 'tools/plugin/index.test.ts': 'it("works", () => {});\n' }],
    ['the README', { 'tools/plugin/README.md': '# The plugin, explained\n' }],
    ["a file of the app's", { 'src/app/page.tsx': 'export default function Page() {}\n' }],
  ])('stays the same when %s changes', (_description, files) => {
    const before = cacheKey(plugin);

    write(files);

    expect(cacheKey(plugin)).toBe(before);
  });

  it('changes with the version of Node.js, which decides whether the loaders can run at all', () => {
    const before = cacheKey(plugin);
    const version = Object.getOwnPropertyDescriptor(process, 'version');
    if (!version) throw new Error('Expected process.version to be a property of process');

    try {
      Object.defineProperty(process, 'version', { ...version, value: 'v0.0.1' });

      expect(cacheKey(plugin)).not.toBe(before);
    } finally {
      Object.defineProperty(process, 'version', version);
    }

    expect(cacheKey(plugin)).toBe(before);
  });

  it('works out a key for a project with no record of what is installed', () => {
    fs.rmSync(path.join(repository, 'yarn.lock'));
    fs.rmSync(path.join(repository, 'node_modules'), { recursive: true });

    expect(cacheKey(plugin)).toMatch(/^[0-9a-f]{64}$/);
  });

  it('describes this plugin unless it is told to look elsewhere', () => {
    expect(cacheKey()).toBe(cacheKey(path.resolve(__dirname, '..')));
    expect(cacheKey()).not.toBe(cacheKey(plugin));
  });
});
