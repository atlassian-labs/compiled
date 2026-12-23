import { getCssFileName } from '../index';

describe('getCssFileName', () => {
  const stylesheet = '._1abc{color:red}';

  it('uses the HTML bundle name by default', () => {
    expect(getCssFileName('index.html', stylesheet)).toMatch(/^index\.[^.]+\.css$/);
  });

  it('uses the configured prefix', () => {
    expect(getCssFileName('index.html', stylesheet, 'compiled')).toMatch(/^compiled\.[^.]+\.css$/);
  });

  it('gives bundles with the same stylesheet the same name under a prefix', () => {
    expect(getCssFileName('a.html', stylesheet, 'compiled')).toBe(
      getCssFileName('b.html', stylesheet, 'compiled')
    );
    expect(getCssFileName('a.html', stylesheet)).not.toBe(getCssFileName('b.html', stylesheet));
  });

  it('uses the HTML bundle name for an empty prefix', () => {
    expect(getCssFileName('index.html', stylesheet, '')).toBe(
      getCssFileName('index.html', stylesheet)
    );
  });

  it.each(['css/compiled', '../compiled', 'css\\compiled'])(
    'rejects the prefix %s, which holds a path separator',
    (prefix) => {
      expect(() => getCssFileName('index.html', stylesheet, prefix)).toThrow(
        'cssFileNamePrefix must not contain a path separator'
      );
    }
  );

  it('changes the name when the stylesheet changes', () => {
    expect(getCssFileName('index.html', stylesheet, 'compiled')).not.toBe(
      getCssFileName('index.html', '._1abc{color:blue}', 'compiled')
    );
  });
});
