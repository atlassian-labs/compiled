import { sort } from '@compiled/css';
import type { Bundle, BundleGraph, NamedBundle } from '@parcel/types';

import {
  buildDeterministicStylesheet,
  collectAssetsWithRules,
  shouldCacheBundleRules,
} from '../index';

jest.mock('@compiled/css', () => {
  const actual = jest.requireActual('@compiled/css');
  return { ...actual, sort: jest.fn(actual.sort) };
});

const sortMock = sort as jest.MockedFunction<typeof sort>;
const sortConfig = { sortAtRulesEnabled: true, sortShorthandEnabled: true };

// Each test uses its own rules so an entry cached by another test is never hit.
let unique = 0;
const assetsFor = (name: string) => [
  { filePath: `/src/${name}.tsx`, rules: [`._${name}${unique}{color:red}`] },
];

beforeEach(() => {
  unique += 1;
  sortMock.mockClear();
});

describe('buildDeterministicStylesheet cache', () => {
  it('sorts an identical stylesheet once', () => {
    const first = buildDeterministicStylesheet(assetsFor('a'), sortConfig);
    const second = buildDeterministicStylesheet(assetsFor('a'), sortConfig);

    expect(second).toBe(first);
    expect(sortMock).toHaveBeenCalledTimes(1);
  });

  it('sorts again when the sort config differs', () => {
    buildDeterministicStylesheet(assetsFor('a'), sortConfig);
    buildDeterministicStylesheet(assetsFor('a'), { ...sortConfig, sortShorthandEnabled: false });

    expect(sortMock).toHaveBeenCalledTimes(2);
  });

  it('returns the same output for a stylesheet that was evicted', () => {
    const names = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'];
    const outputs = names.map((name) => buildDeterministicStylesheet(assetsFor(name), sortConfig));
    expect(sortMock).toHaveBeenCalledTimes(10);

    // 'a' was evicted and is sorted again, 'j' is still cached.
    expect(buildDeterministicStylesheet(assetsFor('a'), sortConfig)).toBe(outputs[0]);
    expect(buildDeterministicStylesheet(assetsFor('j'), sortConfig)).toBe(outputs[9]);
    expect(sortMock).toHaveBeenCalledTimes(11);
  });

  it('keeps a recently used stylesheet when the cache is full', () => {
    const names = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    names.forEach((name) => buildDeterministicStylesheet(assetsFor(name), sortConfig));

    // Using 'a' again makes 'b' the least recently used entry.
    buildDeterministicStylesheet(assetsFor('a'), sortConfig);
    buildDeterministicStylesheet(assetsFor('i'), sortConfig);
    expect(sortMock).toHaveBeenCalledTimes(9);

    buildDeterministicStylesheet(assetsFor('a'), sortConfig);
    expect(sortMock).toHaveBeenCalledTimes(9);

    buildDeterministicStylesheet(assetsFor('b'), sortConfig);
    expect(sortMock).toHaveBeenCalledTimes(10);
  });
});

describe('collectAssetsWithRules', () => {
  const createBundle = (assets: { filePath: string; meta: Record<string, unknown> }[]) => {
    const traverseAssets = jest.fn((visit: (asset: unknown) => void) => assets.forEach(visit));
    return { bundle: { traverseAssets } as unknown as Bundle, traverseAssets };
  };

  const createBundleGraph = (children: Map<Bundle, Bundle[]>) =>
    ({
      traverseBundles: (visit: (bundle: Bundle) => void, start: Bundle) =>
        (children.get(start) ?? []).forEach(visit),
    } as unknown as Pick<BundleGraph<NamedBundle>, 'traverseBundles'>);

  it('collects style rules and skips assets without them', () => {
    const child = createBundle([
      { filePath: '/src/a.tsx', meta: { styleRules: ['._a{color:red}'] } },
      { filePath: '/src/b.tsx', meta: {} },
    ]);
    const html = createBundle([]);
    const bundleGraph = createBundleGraph(new Map([[html.bundle, [child.bundle]]]));

    expect(collectAssetsWithRules(bundleGraph, html.bundle)).toEqual([
      { filePath: '/src/a.tsx', rules: ['._a{color:red}'] },
    ]);
  });

  it('returns the current rules when a rebuild changes the assets of the same bundle', () => {
    const assets = [{ filePath: '/src/a.tsx', meta: { styleRules: ['._a{color:red}'] } }];
    const child = createBundle(assets);
    const html = createBundle([]);
    const bundleGraph = createBundleGraph(new Map([[html.bundle, [child.bundle]]]));

    const before = collectAssetsWithRules(bundleGraph, html.bundle);
    expect(buildDeterministicStylesheet(before, sortConfig)).toBe('._a{color:red}');

    // A watch rebuild keeps the bundle objects and replaces their assets.
    assets[0] = { filePath: '/src/a.tsx', meta: { styleRules: ['._a{color:blue}'] } };

    const after = collectAssetsWithRules(bundleGraph, html.bundle);
    expect(after).toEqual([{ filePath: '/src/a.tsx', rules: ['._a{color:blue}'] }]);
    expect(buildDeterministicStylesheet(after, sortConfig)).toBe('._a{color:blue}');
  });

  it('traverses each child bundle once per worker when the cache is on', () => {
    const childA = createBundle([
      { filePath: '/src/a.tsx', meta: { styleRules: ['._a{color:red}'] } },
    ]);
    const childB = createBundle([
      { filePath: '/src/b.tsx', meta: { styleRules: ['._b{color:red}'] } },
    ]);
    const html = createBundle([]);
    const bundleGraph = createBundleGraph(new Map([[html.bundle, [childA.bundle, childB.bundle]]]));

    const first = collectAssetsWithRules(bundleGraph, html.bundle, true);
    const second = collectAssetsWithRules(bundleGraph, html.bundle, true);

    expect(second).toEqual(first);
    expect(first).toEqual([
      { filePath: '/src/a.tsx', rules: ['._a{color:red}'] },
      { filePath: '/src/b.tsx', rules: ['._b{color:red}'] },
    ]);
    expect(childA.traverseAssets).toHaveBeenCalledTimes(1);
    expect(childB.traverseAssets).toHaveBeenCalledTimes(1);
  });

  it('reads the assets again with the cache off, after a cached call', () => {
    const assets = [{ filePath: '/src/a.tsx', meta: { styleRules: ['._a{color:red}'] } }];
    const child = createBundle(assets);
    const html = createBundle([]);
    const bundleGraph = createBundleGraph(new Map([[html.bundle, [child.bundle]]]));

    collectAssetsWithRules(bundleGraph, html.bundle, true);
    assets[0] = { filePath: '/src/a.tsx', meta: { styleRules: ['._a{color:blue}'] } };

    expect(collectAssetsWithRules(bundleGraph, html.bundle)).toEqual([
      { filePath: '/src/a.tsx', rules: ['._a{color:blue}'] },
    ]);
    expect(child.traverseAssets).toHaveBeenCalledTimes(2);
  });

  // The known limit of the cache, and why it must stay off in a process that builds twice.
  it('returns stale rules with the cache on when a rebuild changes the assets of the same bundle', () => {
    const assets = [{ filePath: '/src/a.tsx', meta: { styleRules: ['._a{color:red}'] } }];
    const child = createBundle(assets);
    const html = createBundle([]);
    const bundleGraph = createBundleGraph(new Map([[html.bundle, [child.bundle]]]));

    collectAssetsWithRules(bundleGraph, html.bundle, true);
    assets[0] = { filePath: '/src/a.tsx', meta: { styleRules: ['._a{color:blue}'] } };

    expect(collectAssetsWithRules(bundleGraph, html.bundle, true)).toEqual([
      { filePath: '/src/a.tsx', rules: ['._a{color:red}'] },
    ]);
  });
});

describe('shouldCacheBundleRules', () => {
  it('is false when the option is unset or false', () => {
    expect(shouldCacheBundleRules({}, {})).toBe(false);
    expect(shouldCacheBundleRules({ cacheBundleRules: false }, {})).toBe(false);
  });

  it('is false when HMR is on', () => {
    expect(shouldCacheBundleRules({ cacheBundleRules: true }, { hmrOptions: {} })).toBe(false);
  });

  it('is false when the dev server is on', () => {
    expect(
      shouldCacheBundleRules({ cacheBundleRules: true }, { serveOptions: { port: 1234 } })
    ).toBe(false);
  });

  // A programmatic watch() or a second run() sets neither option, so it is not detected.
  it('is true whenever HMR and the dev server are off, with the option on', () => {
    expect(
      shouldCacheBundleRules({ cacheBundleRules: true }, { hmrOptions: null, serveOptions: false })
    ).toBe(true);
    expect(shouldCacheBundleRules({ cacheBundleRules: true }, { hmrOptions: undefined })).toBe(
      true
    );
  });
});
