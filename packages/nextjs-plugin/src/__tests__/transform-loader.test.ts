/**
 * @jest-environment node
 */

import fs from 'fs';
import os from 'os';
import path from 'path';

import type { CompiledCssOptions } from '../options';
import { STYLE_SHEET_FILE } from '../plugin-files';
import transformLoader from '../transform-loader';

import { runLoader } from './run-loader';

const SOURCE = `import { cssMap } from '@compiled/react';
import { DISPLAY } from './constants';

const styles = cssMap({ root: { display: DISPLAY } });

export const Component = () => <Box xcss={styles.root} />;
`;

describe('transformLoader', () => {
  let projectDirectory: string;

  beforeEach(() => {
    projectDirectory = fs.realpathSync(
      fs.mkdtempSync(path.join(os.tmpdir(), 'compiled-css-transform-loader-'))
    );
    // A `.git` directory stops the plugin's search for installed packages at this folder.
    fs.mkdirSync(path.join(projectDirectory, '.git'));
    fs.mkdirSync(path.join(projectDirectory, 'src'));
    fs.writeFileSync(
      path.join(projectDirectory, 'src/constants.ts'),
      "export const DISPLAY = 'none';\n"
    );
  });

  afterEach(() => {
    fs.rmSync(projectDirectory, { recursive: true, force: true });
  });

  const run = (
    source: string,
    options: Partial<CompiledCssOptions> = {},
    file = 'src/Component.tsx'
  ) =>
    runLoader(transformLoader, {
      projectDirectory,
      resourcePath: path.join(projectDirectory, file),
      options: { sourceDirectories: ['src'], ...options },
      source,
    });

  it('replaces the styles in a source file with class names', async () => {
    const { content, sourceMap } = await run(SOURCE);

    expect(content).toContain('root: "_1e0cglyw"');
    expect(content).not.toContain('cssMap(');
    expect(sourceMap).toMatchObject({ version: 3 });
  });

  it('has the file import the stylesheet, by its path from the file', async () => {
    const { content = '' } = await run(SOURCE);
    const [, specifier] = /^import "(.+\.css)";$/m.exec(content) ?? [];

    expect(specifier).toBeDefined();
    expect(path.resolve(projectDirectory, 'src', specifier)).toBe(STYLE_SHEET_FILE);
  });

  it('passes a file that never mentions Compiled through as it is', async () => {
    const source = 'export const answer: number = 42;\n';

    await expect(run(source)).resolves.toEqual({
      content: source,
      sourceMap: undefined,
      dependencies: [],
      contextDependencies: [],
    });
  });

  // The stylesheet has no rules for these files. Left uncompiled, Compiled throws if their styles
  // are used.
  it.each([
    ['outside the source directories', 'lib/Component.tsx'],
    ['a test', 'src/Component.test.tsx'],
    ['in a tests directory', 'src/__tests__/Component.tsx'],
    ['in a mocks directory', 'src/__mocks__/Component.tsx'],
  ])('passes a file that is %s through as it is', async (_description, file) => {
    const { content } = await run(SOURCE, {}, file);

    expect(content).toBe(SOURCE);
  });

  it('compiles a file in a source directory outside the project', async () => {
    const shared = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'compiled-css-shared-')));
    fs.writeFileSync(path.join(shared, 'constants.ts'), "export const DISPLAY = 'none';\n");

    try {
      const { content } = await runLoader(transformLoader, {
        projectDirectory,
        resourcePath: path.join(shared, 'Component.tsx'),
        options: { sourceDirectories: ['src', shared] },
        source: SOURCE,
      });

      expect(content).toContain('root: "_1e0cglyw"');
    } finally {
      fs.rmSync(shared, { recursive: true, force: true });
    }
  });

  it('watches the files the styles read values from, and the files that change when packages do', async () => {
    fs.writeFileSync(path.join(projectDirectory, 'yarn.lock'), '# lockfile');
    fs.mkdirSync(path.join(projectDirectory, 'node_modules'));
    fs.writeFileSync(path.join(projectDirectory, 'node_modules/.yarn-state.yml'), '# installed');

    const { dependencies, contextDependencies } = await run(SOURCE);

    expect(dependencies).toEqual([
      path.join(projectDirectory, 'src/constants.ts'),
      path.join(projectDirectory, 'yarn.lock'),
      path.join(projectDirectory, 'node_modules/.yarn-state.yml'),
    ]);
    expect(contextDependencies).toEqual([]);
  });

  it('watches only the files it read when nothing records what is installed', async () => {
    const { dependencies } = await run(SOURCE);

    expect(dependencies).toEqual([path.join(projectDirectory, 'src/constants.ts')]);
  });

  it('gives Compiled the options from the rule', async () => {
    const source = SOURCE.replace("from '@compiled/react'", "from '@acme/styles'");

    const { content } = await run(source, { importSources: ['@acme/styles'] });

    expect(content).toContain('root: "_1e0cglyw"');
  });

  it('fails the file when its styles cannot be compiled', async () => {
    const source = SOURCE.replace('display: DISPLAY', 'display: props.display');

    await expect(run(source)).rejects.toThrow(/Component\.tsx/);
  });

  // The cause can be in a file the styles read a value from. Turbopack caches an error until the
  // file or a registered dependency changes, and the list of files Compiled read is not available
  // when it fails.
  it("has Turbopack try a file that failed again after any change to the app's source", async () => {
    fs.writeFileSync(
      path.join(projectDirectory, 'src/constants.ts'),
      "export const HIDDEN = 'none';\n"
    );

    await expect(run(SOURCE)).rejects.toMatchObject({
      dependencies: [],
      contextDependencies: [path.join(projectDirectory, 'src')],
    });
  });
});
