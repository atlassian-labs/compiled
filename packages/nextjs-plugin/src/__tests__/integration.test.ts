/**
 * @jest-environment node
 */

import { spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';

import { STYLE_SHEET_NAME } from '../plugin-files';

/**
 * Builds a small Next.js app with the plugin the way another project would use it: from `dist`,
 * installed in node_modules, with only the `withCompiledCss` call in next.config. It is the only
 * test that runs Turbopack, so it is the one that catches a change in Next.js that the plugin
 * depends on.
 *
 * Like the webpack loader's tests, it needs `yarn build` to have run first.
 */

const NEXT = require.resolve('next/dist/bin/next');

const PACKAGE = path.resolve(__dirname, '..', '..');

// Turbopack only reads files under the directory that has the lockfile, so the app is built inside
// this repository. `.tmp` is ignored by git.
const REPOSITORY = path.resolve(PACKAGE, '..', '..');

// Next.js 16 needs Node.js 20.9 or later.
const [NODE_MAJOR, NODE_MINOR] = process.versions.node.split('.').map(Number);
const describeWithNext =
  NODE_MAJOR > 20 || (NODE_MAJOR === 20 && NODE_MINOR >= 9) ? describe : describe.skip;

const BUILD_TIMEOUT_MS = 180_000;

// Where pnpm puts a package's files: in a store inside node_modules, with a symlink at the
// package's name.
const PNPM_STORE = 'web/node_modules/.pnpm/@acme+icons@1.0.0/node_modules';

/**
 * A module from a package built with Compiled. It imports the stylesheet that was extracted from
 * it.
 */
const packageComponent = (
  name: string,
  element: string,
  classNames: string
) => `import "./${name.toLowerCase()}.compiled.css";
import { ax } from "@compiled/react/runtime";
import { createElement } from "react";

export function ${name}({ children }) {
  return createElement("${element}", { className: ax(["${classNames}"]) }, children);
}
`;

/**
 * The package.json of such a package, with the `sideEffects` and dependency that Atlassian Design
 * System packages have.
 */
const packageManifest = (name: string, main: string) => `{
  "name": "${name}",
  "version": "1.0.0",
  "type": "module",
  "main": "${main}",
  "module": "${main}",
  "sideEffects": ["**/*.compiled.css"],
  "dependencies": { "@compiled/react": "*" }
}
`;

/**
 * The files of a small repository laid out like a monorepo. The app is in `web`. Beside it is
 * `shared`, a workspace package the app uses as source.
 *
 * Every length is an odd number of pixels, so it appears in the stylesheet as written. Compiled
 * rewrites a length that is shorter in another unit, and 1004px would come out as 753pt.
 */
const LENGTHS = 'web/app/lengths.js';

const FILES: Record<string, string> = {
  'web/package.json': '{ "name": "compiled-css-test-app", "private": true }\n',
  // Turbopack uses the nearest tsconfig or jsconfig above each file. Without this one it would find
  // this repository's tsconfig, whose paths map the Compiled packages to their TypeScript source.
  'jsconfig.json': '{ "compilerOptions": {} }\n',
  'web/next.config.mjs': `import { withCompiledCss } from '@compiled/nextjs-plugin';

export default withCompiledCss({}, { sourceDirectories: ['app', '../shared/src'] });
`,
  'web/app/globals.css': '.global-marker { margin-top: 9001px; }\n',
  'web/app/layout.jsx': `import './globals.css';

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
`,
  // Styles written in the app, in a server component. One value is imported from another file.
  'web/app/page.jsx': `/** @jsxImportSource @compiled/react */
import { cssMap } from '@compiled/react';

import { TOP } from './lengths';

const styles = cssMap({
  root: {
    '@media (min-width: 64rem)': { marginTop: '1007px' },
    '&:active': { marginTop: '1005px' },
    '&:hover': { marginTop: '1003px' },
    marginTop: TOP,
  },
});

export default function Page() {
  return <div css={styles.root}>app</div>;
}
`,
  [LENGTHS]: `export const TOP = '1001px';
`,
  // A page whose only styles are in the shared source, which is outside the app's directory.
  'web/app/shared/page.jsx': `import { Badge } from '@acme/shared';

export default function Page() {
  return <Badge>shared</Badge>;
}
`,
  'shared/package.json':
    '{ "name": "@acme/shared", "version": "1.0.0", "type": "module", "main": "src/index.jsx" }\n',
  'shared/src/index.jsx': `/** @jsxImportSource @compiled/react */
import { cssMap } from '@compiled/react';

const styles = cssMap({ badge: { marginRight: '3001px' } });

export function Badge({ children }) {
  return <span css={styles.badge}>{children}</span>;
}
`,
  // Pages whose only styles come from a package, in a server component and in a client component.
  'web/app/vendor/page.jsx': `import { Button } from '@acme/ui';

export default function Page() {
  return <Button>vendor</Button>;
}
`,
  'web/app/client/page.jsx': `'use client';

import { Link } from '@acme/ui';

export default function Page() {
  return <Link>client</Link>;
}
`,
  // A page whose only styles come from a package installed as a symlink.
  'web/app/linked/page.jsx': `import { Icon } from '@acme/icons';

export default function Page() {
  return <Icon>linked</Icon>;
}
`,
  'web/app/plain/page.jsx': `export default function Page() {
  return <p>plain</p>;
}
`,
  // A package built with Compiled. Nothing in the app uses Chip.
  'web/node_modules/@acme/ui/package.json': packageManifest('@acme/ui', 'dist/index.js'),
  'web/node_modules/@acme/ui/dist/index.js': `export { Button } from './button.js';
export { Link } from './link.js';
export { Chip } from './chip.js';
`,
  'web/node_modules/@acme/ui/dist/button.js': packageComponent(
    'Button',
    'button',
    '_vnda0001 _vndb0002'
  ),
  'web/node_modules/@acme/ui/dist/button.compiled.css': `@media (min-width:64rem){._vndb0002{margin-left:2005px}}
._vnda0001{margin-left:2001px}
`,
  'web/node_modules/@acme/ui/dist/link.js': packageComponent('Link', 'a', '_vnda0001 _vndc0003'),
  'web/node_modules/@acme/ui/dist/link.compiled.css': `._vndc0003:hover{margin-left:2003px}
._vnda0001{margin-left:2001px}
`,
  'web/node_modules/@acme/ui/dist/chip.js': packageComponent('Chip', 'span', '_vnde0005'),
  'web/node_modules/@acme/ui/dist/chip.compiled.css': `._vnde0005{margin-left:2009px}
`,
  // Another package, installed the way pnpm installs one.
  [`${PNPM_STORE}/@acme/icons/package.json`]: packageManifest('@acme/icons', 'dist/icon.js'),
  [`${PNPM_STORE}/@acme/icons/dist/icon.js`]: packageComponent('Icon', 'i', '_vndd0004'),
  [`${PNPM_STORE}/@acme/icons/dist/icon.compiled.css`]: `._vndd0004{margin-left:2007px}
`,
};

// The packages installed as symlinks, and each link's target relative to the directory it is in.
const LINKS: Record<string, string> = {
  'web/node_modules/@acme/shared': '../../../shared',
  'web/node_modules/@acme/icons': '../.pnpm/@acme+icons@1.0.0/node_modules/@acme/icons',
};

const countOf = (text: string, part: string) => text.split(part).length - 1;

describeWithNext('a Next.js app built with the plugin installed as a package', () => {
  let repository: string;
  let app: string;

  function write(files: Record<string, string>) {
    for (const [name, contents] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(repository, name)), { recursive: true });
      fs.writeFileSync(path.join(repository, name), contents);
    }
  }

  /** Runs `next build` on the app and reads the output. */
  function build() {
    const { status, stdout, stderr } = spawnSync(process.execPath, [NEXT, 'build', app], {
      encoding: 'utf8',
      env: { ...process.env, NODE_ENV: 'production', NEXT_TELEMETRY_DISABLED: '1' },
    });
    const output = `${stdout}\n${stderr}`;
    const chunks = path.join(app, '.next/static/chunks');
    const styleSheets = new Map<string, string>();
    if (status === 0) {
      for (const file of fs.readdirSync(chunks).filter((name) => name.endsWith('.css'))) {
        styleSheets.set(file, fs.readFileSync(path.join(chunks, file), 'utf8'));
      }
    }

    return {
      succeeded: status === 0,
      output,
      styleSheets,
      /** The stylesheet that has the Compiled rules. */
      compiledStyleSheet: [...styleSheets.values()].find((css) => css.includes('1001px')) ?? '',
      page: (name: string) =>
        fs.readFileSync(path.join(app, '.next/server/app', `${name}.html`), 'utf8'),
      /** The stylesheets a page links, in order, each named for what it contains. */
      styleSheetsOf(html: string) {
        return [...html.matchAll(/<link rel="stylesheet" href="[^"]*\/([^/"]+\.css)"/g)].map(
          ([, file]) => {
            const css = styleSheets.get(file) ?? '';
            if (css.includes('9001px')) return 'globals';
            return css.includes('1001px')
              ? 'compiled'
              : `unexpected (${file}, ${css.length} bytes)`;
          }
        );
      },
      /** Every file in the server build that contains a Compiled rule. */
      serverFilesWithRules() {
        const server = path.join(app, '.next/server');

        return fs
          .readdirSync(server, { recursive: true, encoding: 'utf8' })
          .filter(
            (file) =>
              file.endsWith('.css') &&
              fs.readFileSync(path.join(server, file), 'utf8').includes('1001px')
          );
      },
    };
  }

  let built: ReturnType<typeof build>;

  beforeAll(() => {
    fs.mkdirSync(path.join(REPOSITORY, '.tmp'), { recursive: true });
    repository = fs.mkdtempSync(path.join(REPOSITORY, '.tmp', 'nextjs-plugin-'));
    app = path.join(repository, 'web');

    write(FILES);
    for (const [name, target] of Object.entries(LINKS)) {
      fs.symlinkSync(target, path.join(repository, name), 'dir');
    }

    // The package as published: `dist`, the placeholder stylesheet and package.json. It is a copy,
    // because a test below edits the code in it.
    if (!fs.existsSync(path.join(PACKAGE, 'dist/index.js'))) {
      throw new Error('@compiled/nextjs-plugin has not been built. Run `yarn build` first.');
    }
    const installed = path.join(app, 'node_modules/@compiled/nextjs-plugin');
    fs.cpSync(path.join(PACKAGE, 'dist'), path.join(installed, 'dist'), { recursive: true });
    for (const file of [STYLE_SHEET_NAME, 'package.json']) {
      fs.copyFileSync(path.join(PACKAGE, file), path.join(installed, file));
    }

    built = build();
    // The build output says what went wrong, so the failure message includes it.
    if (!built.succeeded) throw new Error(`next build failed:\n${built.output}`);
  }, BUILD_TIMEOUT_MS);

  afterAll(() => {
    fs.rmSync(repository, { recursive: true, force: true });
  });

  it('runs the loaders from the package, as JavaScript', () => {
    const installed = fs.readdirSync(path.join(app, 'node_modules/@compiled/nextjs-plugin/dist'));

    expect(installed).toContain('transform-loader.js');
    expect(installed.filter((file) => file.endsWith('.ts') && !file.endsWith('.d.ts'))).toEqual([]);
  });

  it("builds one Compiled stylesheet, beside the app's own", () => {
    expect([...built.styleSheets.keys()]).toHaveLength(2);
    expect(built.compiledStyleSheet).not.toBe('');
  });

  it.each([
    ['styles written in the app', 'index'],
    ["styles written in source outside the app's directory", 'shared'],
    ["a package's styles in a server component", 'vendor'],
    ["a package's styles in a client component", 'client'],
    ['the styles of a package installed as a link', 'linked'],
  ])("loads it after the app's own stylesheet on a page with %s", (_description, name) => {
    expect(built.styleSheetsOf(built.page(name))).toEqual(['globals', 'compiled']);
  });

  it('leaves it off a page with no Compiled styles', () => {
    expect(built.styleSheetsOf(built.page('plain'))).toEqual(['globals']);
  });

  // Turbopack keeps a copy of a stylesheet in the server bundle of each client component that
  // imports it. Nothing reads that copy, and in development a copy that changes on every style edit
  // breaks server hot reloading, so the plugin leaves it as the empty placeholder.
  it('keeps the rules out of what is built for the server', () => {
    expect(built.serverFilesWithRules()).toEqual([]);
  });

  it('gives the elements the class names of rules that are in it', () => {
    const [, appClasses = ''] = /<div class="([^"]+)">app/.exec(built.page('index')) ?? [];
    const [, sharedClasses = ''] = /<span class="([^"]+)">shared/.exec(built.page('shared')) ?? [];

    expect(appClasses.split(' ')).toHaveLength(4);
    expect(sharedClasses.split(' ')).toHaveLength(1);
    for (const className of [...appClasses.split(' '), ...sharedClasses.split(' ')]) {
      expect(className).not.toBe('');
      expect(built.compiledStyleSheet).toContain(`.${className}`);
    }

    expect(built.page('vendor')).toContain('<button class="_vnda0001 _vndb0002">vendor');
    expect(built.page('client')).toContain('<a class="_vnda0001 _vndc0003">client');
    expect(built.page('linked')).toContain('<i class="_vndd0004">linked');
  });

  it('holds each rule once, with none left in another stylesheet', () => {
    const everyStyleSheet = [...built.styleSheets.values()].join('\n');
    const app = ['1001px', '1003px', '1005px', '1007px', '3001px'];
    // 2009px is in the rule of a package component that nothing in the app uses. Every installed
    // package's rules are included.
    const packages = ['2001px', '2003px', '2005px', '2007px', '2009px'];

    for (const marker of [...app, ...packages]) {
      expect(countOf(everyStyleSheet, marker)).toBe(1);
      expect(countOf(built.compiledStyleSheet, marker)).toBe(1);
    }
  });

  it('has the rules of the app and of the packages in the order Compiled needs', () => {
    const css = built.compiledStyleSheet;
    const positionOf = (marker: string) => css.indexOf(marker);

    // Plain rules, then :hover, then :active, then media queries, whichever file each came from.
    const plain = [
      positionOf('margin-top:1001px'),
      positionOf('margin-left:2001px'),
      positionOf('margin-left:2007px'),
      positionOf('margin-left:2009px'),
      positionOf('margin-right:3001px'),
    ];
    const hover = [positionOf('margin-top:1003px'), positionOf('margin-left:2003px')];
    const active = [positionOf('margin-top:1005px')];
    const media = [positionOf('margin-top:1007px'), positionOf('margin-left:2005px')];

    expect(Math.min(...plain)).toBeGreaterThanOrEqual(0);
    expect(Math.min(...hover)).toBeGreaterThan(Math.max(...plain));
    expect(Math.min(...active)).toBeGreaterThan(Math.max(...hover));
    expect(Math.min(...media)).toBeGreaterThan(Math.max(...active));
  });

  // Turbopack caches a loader's error across builds the same way as a result, until a dependency
  // the loader registered changes. A loader that failed without registering one would leave the
  // build broken until the cache was deleted.
  describe('when a style cannot be compiled', () => {
    let broken: ReturnType<typeof build>;
    let fixed: ReturnType<typeof build>;

    beforeAll(() => {
      // The mistake is in the file the style imports its value from. The file with the style is not
      // touched.
      write({ [LENGTHS]: "export const UP = '1001px';\n" });
      broken = build();

      write({ [LENGTHS]: FILES[LENGTHS] });
      fixed = build();
    }, BUILD_TIMEOUT_MS);

    it('stops the build, and names the file that has the style', () => {
      expect(broken.succeeded).toBe(false);
      expect(broken.output).toContain('web/app/page.jsx');
    });

    it('builds again once the mistake is put right', () => {
      expect(fixed.output).not.toContain('web/app/page.jsx');
      expect(fixed.succeeded).toBe(true);
      expect(countOf(fixed.compiledStyleSheet, 'margin-top:1001px')).toBe(1);
    });
  });

  // Turbopack caches each loader's output across builds and does not track the loader's own code.
  // The key in the loader options is what invalidates it. See cache-key.ts.
  describe("when the plugin's own code changes between builds", () => {
    const installed = (name: string) =>
      path.join(app, 'node_modules/@compiled/nextjs-plugin/dist', name);
    const original = new Map<string, string>();
    let broken: ReturnType<typeof build>;
    let changed: ReturnType<typeof build>;

    function rewrite(name: string, edit: (code: string) => string) {
      const code = fs.readFileSync(installed(name), 'utf8');
      const edited = edit(code);
      if (edited === code) throw new Error(`Expected the edit to change ${name}`);

      original.set(name, code);
      fs.writeFileSync(installed(name), edited);
    }

    function restore(name: string) {
      const code = original.get(name);
      if (code !== undefined) fs.writeFileSync(installed(name), code);
    }

    beforeAll(() => {
      // A loader that cannot be loaded at all, as happens with a bug in the plugin or a missing
      // package.
      rewrite('loader-context.js', (code) => `require('./a-file-that-is-not-there');\n${code}`);
      broken = build();

      // Then that is fixed, and a loader is changed to return something it did not return before.
      restore('loader-context.js');
      rewrite('style-sheet-loader.js', (code) =>
        code.replace(
          'callback(null, styleSheet.css)',
          "callback(null, styleSheet.css + '.changed{margin-top:7001px}')"
        )
      );
      changed = build();
    }, BUILD_TIMEOUT_MS);

    afterAll(() => {
      [...original.keys()].forEach(restore);
    });

    it('stops the build while a loader cannot be loaded', () => {
      expect(broken.succeeded).toBe(false);
      expect(broken.output).toContain("Cannot find module './a-file-that-is-not-there'");
    });

    // Neither the error nor the old code's output is left over from the earlier builds.
    it('builds with the new code once it can', () => {
      expect(changed.output).not.toContain('a-file-that-is-not-there');
      expect(changed.succeeded).toBe(true);
      expect(countOf(built.compiledStyleSheet, 'margin-top:7001px')).toBe(0);
      expect(countOf(changed.compiledStyleSheet, 'margin-top:7001px')).toBe(1);
    });
  });
});
