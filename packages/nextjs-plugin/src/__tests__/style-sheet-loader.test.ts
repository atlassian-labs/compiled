/**
 * @jest-environment node
 */

import fs from 'fs';
import os from 'os';
import path from 'path';

import { STYLE_SHEET_FILE } from '../plugin-files';
import styleSheetLoader from '../style-sheet-loader';

import { runLoader } from './run-loader';

const COMPONENT = `import { cssMap } from '@compiled/react';

const styles = cssMap({ root: { display: 'none' } });

export const Component = () => <Box xcss={styles.root} />;
`;

describe('styleSheetLoader', () => {
  let projectDirectory: string;

  beforeEach(() => {
    projectDirectory = fs.realpathSync(
      fs.mkdtempSync(path.join(os.tmpdir(), 'compiled-css-style-sheet-loader-'))
    );
    // A `.git` directory stops the plugin's search for installed packages at this folder.
    fs.mkdirSync(path.join(projectDirectory, '.git'));
  });

  afterEach(() => {
    fs.rmSync(projectDirectory, { recursive: true, force: true });
  });

  function write(files: Record<string, string>) {
    for (const [name, contents] of Object.entries(files)) {
      const file = path.join(projectDirectory, name);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, contents);
    }
  }

  const PLACEHOLDER = fs.readFileSync(STYLE_SHEET_FILE, 'utf8');

  const run = (source = PLACEHOLDER, resourcePath = STYLE_SHEET_FILE) =>
    runLoader(styleSheetLoader, {
      projectDirectory,
      resourcePath,
      options: { sourceDirectories: ['src'] },
      source,
    });

  it('replaces the placeholder with every rule in the app', async () => {
    write({
      'src/Component.tsx': COMPONENT,
      'node_modules/@acme/button/dist/button.compiled.css': '._vendor01{margin-top:0}',
    });

    const { content, sourceMap } = await run();

    expect(content).toBe('._vendor01{margin-top:0}\n._1e0cglyw{display:none}');
    expect(sourceMap).toBeUndefined();
  });

  it('tells Turbopack what the stylesheet was built from', async () => {
    write({
      'yarn.lock': '# lockfile',
      'src/Component.tsx': COMPONENT,
      'node_modules/@acme/button/dist/button.compiled.css': '._vendor01{margin-top:0}',
    });

    const { dependencies, contextDependencies } = await run();

    expect(contextDependencies).toEqual([path.join(projectDirectory, 'src')]);
    expect(dependencies).toEqual([
      path.join(projectDirectory, 'yarn.lock'),
      path.join(projectDirectory, 'node_modules/@acme/button/dist/button.compiled.css'),
    ]);
  });

  it('returns an empty stylesheet when the app has no styles', async () => {
    write({ 'src/index.ts': 'export const answer = 42;\n' });

    await expect(run()).resolves.toEqual({
      content: '',
      sourceMap: undefined,
      dependencies: [],
      contextDependencies: [path.join(projectDirectory, 'src')],
    });
  });

  // After the rules in next.config change, Turbopack reruns cached loader tasks from the old rules
  // with whichever loader is now in the same position. Building the stylesheet for each of them
  // took half a minute in an app with a thousand such files.
  it('leaves a file that is not the placeholder as it is, without building the stylesheet', async () => {
    const source = 'import "./button.compiled.css";\nexport var Button = function () {};\n';
    const packageFile = path.join(projectDirectory, 'node_modules/@acme/ui/button.js');

    // There is no source directory, so building the stylesheet would throw.
    await expect(run(source, packageFile)).resolves.toEqual({
      content: source,
      sourceMap: undefined,
      dependencies: [],
      contextDependencies: [],
    });
    await expect(run('', packageFile)).resolves.toMatchObject({ content: '' });
  });

  it('fails when the stylesheet cannot be built', async () => {
    await expect(run()).rejects.toThrow(
      `The source directory ${path.join(projectDirectory, 'src')} does not exist`
    );
  });

  // Turbopack caches an error until a dependency the loader registered changes. A loader that
  // throws before registering one leaves the stylesheet, and every page that loads it, broken after
  // the style is fixed.
  it('has Turbopack build the stylesheet again once a style that would not compile is put right', async () => {
    write({ 'src/Component.tsx': COMPONENT.replace("display: 'none'", 'display: props.display') });

    const failure = run();

    await expect(failure).rejects.toThrow(/Component\.tsx/);
    await expect(failure).rejects.toMatchObject({
      dependencies: [],
      contextDependencies: [path.join(projectDirectory, 'src')],
    });
  });

  it('has Turbopack build the stylesheet again once a source directory that was missing is there', async () => {
    await expect(run()).rejects.toMatchObject({
      contextDependencies: [path.join(projectDirectory, 'src')],
    });
  });
});
