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

  it('changes the name when the stylesheet changes', () => {
    expect(getCssFileName('index.html', stylesheet, 'compiled')).not.toBe(
      getCssFileName('index.html', '._1abc{color:blue}', 'compiled')
    );
  });
});
