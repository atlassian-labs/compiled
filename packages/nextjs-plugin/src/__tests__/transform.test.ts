/**
 * @jest-environment node
 */

import fs from 'fs';
import os from 'os';
import path from 'path';

import { extractStyles, transformSource, usesCompiled } from '../transform';

const STYLE_SHEET_IMPORT = '../plugin/compiled-style-sheet.css';

const HIDDEN_SOURCE = `/** @jsxImportSource @compiled/react */
import { cssMap } from '@compiled/react';

const styles = cssMap({
  hidden: { display: 'none' },
});

export const Hidden = () => <div css={styles.hidden} />;
`;

const TOKEN_SOURCE = `import { cssMap } from '@atlaskit/css';
import { token } from '@acme/tokens';

const styles = cssMap({
  padded: { paddingBlock: token('space.150') },
});

export const Padded = () => <Box xcss={styles.padded} />;
`;

describe('usesCompiled', () => {
  it.each([
    ["import { cssMap } from '@atlaskit/css';", true],
    ["import { css } from '@compiled/react';", true],
    ['/** @jsxImportSource @compiled/react */', true],
    ["import { Box } from '@atlaskit/primitives/compiled/box';", false],
    ['', false],
  ])('%s -> %s', (code, expected) => {
    expect(usesCompiled(code, {})).toBe(expected);
  });

  it('counts a module named in importSources', () => {
    const code = "import { cssMap } from '@acme/styles';";

    expect(usesCompiled(code, {})).toBe(false);
    expect(usesCompiled(code, { importSources: ['@acme/styles'] })).toBe(true);
  });
});

describe('transformSource', () => {
  let projectDirectory: string;

  beforeEach(() => {
    projectDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'compiled-css-transform-'));
  });

  afterEach(() => {
    fs.rmSync(projectDirectory, { recursive: true, force: true });
  });

  const sourceFile = (code: string, name = 'Component.tsx') => ({
    code,
    filename: path.join(projectDirectory, name),
    projectDirectory,
    styleSheetImport: STYLE_SHEET_IMPORT,
  });

  it('replaces each style with the class names of its rules', async () => {
    const { code, styleRules } = await transformSource(sourceFile(HIDDEN_SOURCE), {});

    expect(styleRules).toEqual(['._1e0cglyw{display:none}']);
    expect(code).toContain('hidden: "_1e0cglyw"');
    expect(code).toContain('className={ax([styles.hidden])}');
  });

  it('leaves no runtime styles in the code', async () => {
    const { code } = await transformSource(sourceFile(HIDDEN_SOURCE), {});

    expect(code).not.toContain('cssMap(');
    expect(code).not.toContain('display');
    expect(code).not.toMatch(/\bC[CS]\b/);
    expect(code).not.toContain('require(');
  });

  describe('the import of the stylesheet', () => {
    const importLine = `import "${STYLE_SHEET_IMPORT}";`;

    it('is added to a file that has rules', async () => {
      const { code } = await transformSource(sourceFile(HIDDEN_SOURCE), {});

      expect(code.split('\n').filter((line) => line.includes('.css'))).toEqual([importLine]);
    });

    // CSS loads in import order. The webpack loader puts its imports first too.
    it('goes in front of the imports the file already had', async () => {
      const source = HIDDEN_SOURCE.replace(
        "import { cssMap } from '@compiled/react';",
        "import './theme.css';\nimport { useState } from 'react';\nimport { cssMap } from '@compiled/react';"
      );

      const { code } = await transformSource(sourceFile(source), {});
      const imports = code.split('\n').filter((line) => line.startsWith('import '));

      expect(imports).toContain(importLine);
      expect(imports.indexOf(importLine)).toBeLessThan(imports.indexOf("import './theme.css';"));
      expect(imports.indexOf(importLine)).toBeLessThan(
        imports.indexOf("import { useState } from 'react';")
      );
    });

    it('stays behind a directive, which has to come first', async () => {
      const { code } = await transformSource(sourceFile(`'use client';\n\n${HIDDEN_SOURCE}`), {});
      const statements = code
        .split('\n')
        .filter((line) => line.startsWith("'use client'") || line.startsWith('import '));

      expect(statements[0]).toBe("'use client';");
      expect(statements.slice(1)).toContain(importLine);
    });

    it('is left out of a file that mentions Compiled but has no rules', async () => {
      const source =
        "import type { XCSSProp } from '@compiled/react';\n\nexport type Props = { xcss?: unknown };\n";

      const { code, styleRules } = await transformSource(sourceFile(source), {});

      expect(styleRules).toEqual([]);
      expect(code).not.toContain('.css');
    });
  });

  it('keeps the source as TypeScript and JSX for the bundler to compile', async () => {
    const typed = HIDDEN_SOURCE.replace('() =>', '(): React.ReactNode =>');
    const { code } = await transformSource(sourceFile(typed), {});

    expect(code).toContain('(): React.ReactNode => <div');
  });

  it('returns a source map', async () => {
    const { map } = await transformSource(sourceFile(HIDDEN_SOURCE), {});

    expect(map).toMatchObject({ version: 3, sources: [expect.stringContaining('Component.tsx')] });
  });

  it('runs the transformer plugins before Compiled', async () => {
    // Stands in for a design system plugin that turns each token() call into a CSS variable.
    const tokensPlugin = path.join(projectDirectory, 'tokens-babel-plugin.js');
    fs.writeFileSync(
      tokensPlugin,
      `module.exports = ({ types: t }) => ({
  visitor: {
    // Traverses from Program, so every call is replaced before Compiled visits the styles around
    // it.
    Program(program) {
      program.traverse({
        CallExpression(call) {
          if (call.get('callee').isIdentifier({ name: 'token' })) {
            call.replaceWith(t.stringLiteral('var(--space-150)'));
          }
        },
      });
    },
  },
});
`
    );
    const source = sourceFile(TOKEN_SOURCE);

    // Compiled cannot evaluate a token() call, so the plugin has to replace it first.
    await expect(transformSource(source, {})).rejects.toThrow("Cannot find module '@acme/tokens'");

    const { styleRules } = await transformSource(source, {
      transformerBabelPlugins: [tokensPlugin],
    });

    expect(styleRules).toEqual([
      expect.stringMatching(/^\._[0-9a-z]{8}\{padding-block:var\(--space-150\)\}$/),
    ]);
  });

  it('compiles the exports of a module named in importSources', async () => {
    const code = TOKEN_SOURCE.replace("from '@atlaskit/css'", "from '@acme/styles'").replace(
      "token('space.150')",
      "'8px'"
    );

    const withoutSource = await transformSource(sourceFile(code), {});
    const withSource = await transformSource(sourceFile(code), { importSources: ['@acme/styles'] });

    expect(withoutSource.styleRules).toEqual([]);
    expect(withoutSource.code).toContain('cssMap({');
    expect(withSource.styleRules).toEqual(['._1rjcftgi{padding-block:8px}']);
    expect(withSource.code).toContain('padded: "_1rjcftgi"');
  });

  it('reports the files it read values from', async () => {
    const constants = path.join(projectDirectory, 'constants.ts');
    fs.writeFileSync(constants, "export const HIDDEN = 'none';\n");
    const code = HIDDEN_SOURCE.replace(
      "import { cssMap } from '@compiled/react';",
      "import { cssMap } from '@compiled/react';\nimport { HIDDEN } from './constants';"
    ).replace("display: 'none'", 'display: HIDDEN');

    const { styleRules, includedFiles } = await transformSource(sourceFile(code), {});

    expect(styleRules).toEqual(['._1e0cglyw{display:none}']);
    expect(includedFiles).toEqual([constants]);
  });

  it('returns no rules for a file with no styles', async () => {
    const { code, styleRules, includedFiles } = await transformSource(
      sourceFile('export const answer = 42;\n'),
      {}
    );

    expect(code).toBe('export const answer = 42;');
    expect(styleRules).toEqual([]);
    expect(includedFiles).toEqual([]);
  });

  it('rejects when the source cannot be parsed', async () => {
    await expect(transformSource(sourceFile('const = ;'), {})).rejects.toThrow(
      /Component\.tsx: Unexpected token/
    );
  });
});

describe('extractStyles', () => {
  it('finds the same rules as transformSource', async () => {
    const source = {
      code: HIDDEN_SOURCE,
      filename: path.join(os.tmpdir(), 'Component.tsx'),
      projectDirectory: os.tmpdir(),
    };

    const extracted = await extractStyles(source, {});
    const transformed = await transformSource(
      { ...source, styleSheetImport: STYLE_SHEET_IMPORT },
      {}
    );

    expect(extracted).toEqual({
      styleRules: transformed.styleRules,
      includedFiles: transformed.includedFiles,
    });
    expect(extracted.styleRules).toEqual(['._1e0cglyw{display:none}']);
  });
});
