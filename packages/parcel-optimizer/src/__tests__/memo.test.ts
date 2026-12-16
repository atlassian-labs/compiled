import { sort } from '@compiled/css';
import type { Bundle, BundleGraph, NamedBundle } from '@parcel/types';

import { buildDeterministicStylesheet, collectAssetsWithRules } from '../index';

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

  it('traverses a child bundle shared by two HTML bundles once', () => {
    const shared = createBundle([
      { filePath: '/src/shared.tsx', meta: { styleRules: ['._s{color:red}'] } },
    ]);
    const onlyFirst = createBundle([
      { filePath: '/src/first.tsx', meta: { styleRules: ['._f{color:blue}'] } },
    ]);
    const firstHtml = createBundle([]);
    const secondHtml = createBundle([]);
    const bundleGraph = createBundleGraph(
      new Map([
        [firstHtml.bundle, [shared.bundle, onlyFirst.bundle]],
        [secondHtml.bundle, [shared.bundle]],
      ])
    );

    expect(collectAssetsWithRules(bundleGraph, firstHtml.bundle)).toEqual([
      { filePath: '/src/shared.tsx', rules: ['._s{color:red}'] },
      { filePath: '/src/first.tsx', rules: ['._f{color:blue}'] },
    ]);
    expect(collectAssetsWithRules(bundleGraph, secondHtml.bundle)).toEqual([
      { filePath: '/src/shared.tsx', rules: ['._s{color:red}'] },
    ]);

    expect(shared.traverseAssets).toHaveBeenCalledTimes(1);
    expect(onlyFirst.traverseAssets).toHaveBeenCalledTimes(1);
  });
});
