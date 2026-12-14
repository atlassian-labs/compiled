/**
 * @jest-environment node
 */

import fs from 'fs';
import os from 'os';
import path from 'path';

import { buildStyleSheet } from '../style-sheet';

const ONE_MINUTE_MS = 60_000;

/** A source file with one Compiled style. */
const component = (style: string) => `import { cssMap } from '@compiled/react';

const styles = cssMap({ root: ${style} });

export const Component = () => <Box xcss={styles.root} />;
`;

const countOf = (text: string, part: string) => text.split(part).length - 1;

describe('buildStyleSheet', () => {
  let workspace: string;
  let edits = 0;

  beforeEach(() => {
    // Resolved, because the temporary directory is a symlink on macOS and the plugin reports real
    // paths.
    workspace = fs.realpathSync(
      fs.mkdtempSync(path.join(os.tmpdir(), 'compiled-css-style-sheet-'))
    );
    // A `.git` directory stops the plugin's search for installed packages at this folder.
    fs.mkdirSync(path.join(workspace, '.git'));
  });

  afterEach(() => {
    fs.rmSync(workspace, { recursive: true, force: true });
  });

  function write(files: Record<string, string>, root = workspace) {
    for (const [name, contents] of Object.entries(files)) {
      const file = path.join(root, name);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, contents);

      // Each write gets a later modified time, so a rewrite within the same tick still counts as a
      // change.
      const modified = new Date(Date.now() + ONE_MINUTE_MS * ++edits);
      fs.utimesSync(file, modified, modified);
    }
  }

  const build = (root = workspace) => buildStyleSheet(root, { sourceDirectories: ['src'] });

  it('collects the rules from every source file and every stylesheet a package ships', async () => {
    write({
      'src/Hidden.tsx': component("{ display: 'none' }"),
      'src/nested/deeper/Red.tsx': component("{ color: 'red' }"),
      'node_modules/@acme/button/dist/esm/button.compiled.css': '._vendor01{margin-top:0}',
      'node_modules/@acme/button/node_modules/@acme/icon/dist/icon.compiled.css':
        '._vendor02{margin-left:0}',
    });

    const { css } = await build();

    expect(css).toContain('{display:none}');
    expect(css).toContain('{color:red}');
    expect(css).toContain('._vendor01{margin-top:0}');
    expect(css).toContain('._vendor02{margin-left:0}');
  });

  it('puts the rules in the order Compiled needs, whichever file they came from', async () => {
    write({
      'node_modules/@acme/button/dist/button.compiled.css':
        '@media (min-width:30rem){._vendor03{color:blue}}\n._vendor04:hover{color:green}',
      'src/Component.tsx': component("{ '&:active': { color: 'purple' }, color: 'red' }"),
    });

    const { css } = await build();

    const plain = css.indexOf('{color:red}');
    const hover = css.indexOf(':hover{color:green}');
    const active = css.indexOf(':active{color:purple}');
    const media = css.indexOf('@media (min-width:30rem)');

    expect(plain).toBeGreaterThanOrEqual(0);
    expect(hover).toBeGreaterThan(plain);
    expect(active).toBeGreaterThan(hover);
    expect(media).toBeGreaterThan(active);
  });

  it('puts a shorthand property in front of its longhands', async () => {
    write({
      'node_modules/@acme/button/dist/button.compiled.css': '._vendor05{border-top-color:red}',
      'src/Component.tsx': component("{ border: 'none' }"),
    });

    const { css } = await build();

    expect(css.indexOf('{border:none}')).toBeGreaterThanOrEqual(0);
    expect(css.indexOf('{border-top-color:red}')).toBeGreaterThan(css.indexOf('{border:none}'));
  });

  it('includes a rule once, however many files and builds of a package have it', async () => {
    write({
      'src/One.tsx': component("{ display: 'none' }"),
      'src/Two.tsx': component("{ display: 'none' }"),
      'node_modules/@acme/button/dist/cjs/button.compiled.css': '._vendor01{margin-top:0}',
      'node_modules/@acme/button/dist/esm/button.compiled.css': '._vendor01{margin-top:0}',
      'node_modules/@acme/tag/dist/esm/tag.compiled.css':
        '._vendor01{margin-top:0}\n._vendor06{margin-right:0}',
    });

    const { css } = await build();

    expect(countOf(css, '{display:none}')).toBe(1);
    expect(countOf(css, '._vendor01{margin-top:0}')).toBe(1);
    expect(countOf(css, '._vendor06{margin-right:0}')).toBe(1);
  });

  it('leaves out the styles in tests, mocks and type declarations', async () => {
    write({
      'src/Component.tsx': component("{ display: 'none' }"),
      'src/Component.test.tsx': component("{ color: 'red' }"),
      'src/Component.spec.tsx': component("{ color: 'green' }"),
      'src/__tests__/helper.tsx': component("{ color: 'blue' }"),
      'src/__mocks__/Component.tsx': component("{ color: 'purple' }"),
      'src/types.d.ts': component("{ color: 'orange' }"),
    });

    const { css } = await build();

    expect(css).toContain('{display:none}');
    expect(css).not.toContain('color');
  });

  it('does not run Compiled on a file that never mentions it', async () => {
    write({
      'src/Component.tsx': component("{ display: 'none' }"),
      // Babel cannot parse this, so a passing build shows the file was skipped.
      'src/data.js': 'this is not ((( JavaScript',
    });

    const { css } = await build();

    expect(css).toContain('{display:none}');
  });

  it('only looks in node_modules for stylesheets that packages ship', async () => {
    write({
      'src/Component.tsx': component("{ display: 'none' }"),
      'src/styles/app.compiled.css': '._appsheet{color:red}',
      'node_modules/@acme/button/dist/button.css': '._plaincss{color:green}',
      'node_modules/.cache/tool/button.compiled.css': '._cached01{color:blue}',
    });

    const { css } = await build();

    expect(css).toContain('{display:none}');
    expect(css).not.toContain('color');
  });

  it('reports what the stylesheet was built from', async () => {
    write({
      'yarn.lock': '# lockfile',
      'shared/constants.ts': "export const HIDDEN = 'none';\n",
      'src/constants.ts': "export const RED = 'red';\n",
      'src/Component.tsx': `import { HIDDEN } from '../shared/constants';
import { RED } from './constants';
${component('{ display: HIDDEN, color: RED }')}`,
      'node_modules/@acme/button/dist/button.compiled.css': '._vendor01{margin-top:0}',
    });

    const { css, fileDependencies } = await build();

    expect(css).toContain('{display:none}');
    expect(css).toContain('{color:red}');
    // src/constants.ts is not listed, because the loader registers each source directory as a
    // whole.
    expect(fileDependencies).toEqual([
      path.join(workspace, 'yarn.lock'),
      path.join(workspace, 'node_modules/@acme/button/dist/button.compiled.css'),
      path.join(workspace, 'shared/constants.ts'),
    ]);
  });

  it('returns an empty stylesheet for a project with no styles', async () => {
    write({ 'src/index.ts': 'export const answer = 42;\n' });

    await expect(build()).resolves.toEqual({ css: '', fileDependencies: [] });
  });

  it('rejects when a source directory does not exist', async () => {
    await expect(build()).rejects.toThrow(
      `The source directory ${path.join(workspace, 'src')} does not exist`
    );
  });

  it('rejects when the styles in a file cannot be compiled', async () => {
    write({ 'src/Component.tsx': component('{ display: props.display }') });

    await expect(build()).rejects.toThrow(/Component\.tsx/);
  });

  describe('when the project is built again', () => {
    it('picks up a source file that changed', async () => {
      write({ 'src/Component.tsx': component("{ display: 'none' }") });
      const before = await build();

      write({ 'src/Component.tsx': component("{ display: 'block' }") });
      const after = await build();

      expect(before.css).toContain('{display:none}');
      expect(after.css).toContain('{display:block}');
      expect(after.css).not.toContain('{display:none}');
    });

    it('picks up a change to a file the styles read a value from', async () => {
      write({
        'src/constants.ts': "export const DISPLAY = 'none';\n",
        'src/Component.tsx': `import { DISPLAY } from './constants';\n${component(
          '{ display: DISPLAY }'
        )}`,
      });
      const before = await build();

      write({ 'src/constants.ts': "export const DISPLAY = 'block';\n" });
      const after = await build();

      expect(before.css).toContain('{display:none}');
      expect(after.css).toContain('{display:block}');
      expect(after.css).not.toContain('{display:none}');
    });

    it('picks up source files that were added and removed', async () => {
      write({ 'src/Old.tsx': component("{ display: 'none' }") });
      const before = await build();

      fs.rmSync(path.join(workspace, 'src/Old.tsx'));
      write({ 'src/New.tsx': component("{ display: 'block' }") });
      const after = await build();

      expect(before.css).toContain('{display:none}');
      expect(after.css).toContain('{display:block}');
      expect(after.css).not.toContain('{display:none}');
    });

    it('picks up a stylesheet that a package changed', async () => {
      write({
        'yarn.lock': '# lockfile',
        'src/index.ts': 'export const answer = 42;\n',
        'node_modules/@acme/button/dist/button.compiled.css': '._vendor01{margin-top:0}',
      });
      const before = await build();

      write({
        'node_modules/@acme/button/dist/button.compiled.css': '._vendor07{margin-bottom:0}',
      });
      const after = await build();

      expect(before.css).toBe('._vendor01{margin-top:0}');
      expect(after.css).toBe('._vendor07{margin-bottom:0}');
    });

    it('finds the stylesheets of a newly installed package once the lockfile changes', async () => {
      write({
        'yarn.lock': '# lockfile',
        'src/index.ts': 'export const answer = 42;\n',
        'node_modules/@acme/button/dist/button.compiled.css': '._vendor01{margin-top:0}',
      });
      await build();

      write({
        'yarn.lock': '# lockfile, with @acme/tag',
        'node_modules/@acme/tag/dist/tag.compiled.css': '._vendor06{margin-right:0}',
      });
      const { css, fileDependencies } = await build();

      expect(css).toContain('._vendor06{margin-right:0}');
      expect(fileDependencies).toContain(
        path.join(workspace, 'node_modules/@acme/tag/dist/tag.compiled.css')
      );
    });

    it('finds the stylesheets of a package whose install finished after the lockfile changed', async () => {
      write({
        'yarn.lock': '# lockfile',
        'node_modules/.yarn-state.yml': '# installed',
        'src/index.ts': 'export const answer = 42;\n',
        'node_modules/@acme/button/dist/button.compiled.css': '._vendor01{margin-top:0}',
      });
      await build();

      // Yarn updates the lockfile first, so a build can run before the package is in place.
      write({ 'yarn.lock': '# lockfile, with @acme/tag' });
      const during = await build();

      // Yarn then puts the package in node_modules and updates its install state file.
      write({
        'node_modules/@acme/tag/dist/tag.compiled.css': '._vendor06{margin-right:0}',
        'node_modules/.yarn-state.yml': '# installed, with @acme/tag',
      });
      const after = await build();

      expect(during.css).not.toContain('._vendor06');
      expect(after.css).toContain('._vendor06{margin-right:0}');
      expect(after.fileDependencies.slice(0, 2)).toEqual([
        path.join(workspace, 'yarn.lock'),
        path.join(workspace, 'node_modules/.yarn-state.yml'),
      ]);
    });

    it('looks again when a stylesheet it knew about has gone', async () => {
      write({
        'yarn.lock': '# lockfile',
        'src/index.ts': 'export const answer = 42;\n',
        'node_modules/@acme/button/dist/button.compiled.css': '._vendor01{margin-top:0}',
      });
      await build();

      fs.rmSync(path.join(workspace, 'node_modules/@acme/button'), { recursive: true });
      write({ 'node_modules/@acme/tag/dist/tag.compiled.css': '._vendor06{margin-right:0}' });
      const { css, fileDependencies } = await build();

      expect(css).toBe('._vendor06{margin-right:0}');
      expect(fileDependencies).toEqual([
        path.join(workspace, 'yarn.lock'),
        path.join(workspace, 'node_modules/@acme/tag/dist/tag.compiled.css'),
      ]);
    });

    it('finds a newly installed package straight away when there is no lockfile to watch', async () => {
      write({
        'src/index.ts': 'export const answer = 42;\n',
        'node_modules/@acme/button/dist/button.compiled.css': '._vendor01{margin-top:0}',
      });
      await build();

      write({ 'node_modules/@acme/tag/dist/tag.compiled.css': '._vendor06{margin-right:0}' });
      const { css } = await build();

      expect(css).toContain('._vendor06{margin-right:0}');
    });
  });

  describe('in a monorepo', () => {
    it('finds the packages hoisted above the project', async () => {
      const project = path.join(workspace, 'apps/web');
      write({
        'yarn.lock': '# lockfile',
        'node_modules/@acme/button/dist/button.compiled.css': '._vendor01{margin-top:0}',
        'apps/web/node_modules/@acme/tag/dist/tag.compiled.css': '._vendor06{margin-right:0}',
        'apps/web/src/Component.tsx': component("{ display: 'none' }"),
        // Another project's node_modules is not searched.
        'apps/docs/node_modules/@acme/docs/dist/docs.compiled.css': '._vendor08{margin-bottom:0}',
      });

      const { css, fileDependencies } = await build(project);

      expect(css).toContain('._vendor01{margin-top:0}');
      expect(css).toContain('._vendor06{margin-right:0}');
      expect(css).toContain('{display:none}');
      expect(css).not.toContain('._vendor08');
      expect(fileDependencies[0]).toBe(path.join(workspace, 'yarn.lock'));
    });

    it('takes rules from a source directory outside the project', async () => {
      const project = path.join(workspace, 'apps/web');
      write({
        'apps/web/src/Page.tsx': component("{ display: 'none' }"),
        'packages/ui/src/Button.tsx': component("{ color: 'red' }"),
        'packages/api/src/handler.tsx': component("{ color: 'blue' }"),
      });

      const { css } = await buildStyleSheet(project, {
        sourceDirectories: ['src', '../../packages/ui/src'],
      });

      expect(css).toContain('{display:none}');
      expect(css).toContain('{color:red}');
      expect(css).not.toContain('{color:blue}');
    });
  });

  it('reads a file once when two source directories both hold it', async () => {
    write({ 'src/components/Component.tsx': component("{ display: 'none' }") });

    const { css } = await buildStyleSheet(workspace, {
      sourceDirectories: ['src', 'src/components'],
    });

    expect(css).toBe('._1e0cglyw{display:none}');
  });
});
