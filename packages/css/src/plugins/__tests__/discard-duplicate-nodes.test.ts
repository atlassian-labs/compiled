import postcss from 'postcss';

import { discardDuplicateNodes } from '../discard-duplicate-nodes';

const transform = (css: string) =>
  postcss([discardDuplicateNodes()]).process(css, { from: undefined }).css;

describe('discard duplicate nodes plugin', () => {
  it('keeps the last of two identical rules', () => {
    expect(transform('._a{color:red}._b{color:blue}._a{color:red}')).toBe(
      '._b{color:blue}._a{color:red}'
    );
  });

  it('removes only the repeated declarations from an earlier rule with the same selector', () => {
    expect(transform('._a{color:red;margin:0}._a{color:red}')).toBe('._a{margin:0}._a{color:red}');
  });

  it('keeps rules with different selectors', () => {
    expect(transform('._a{color:red}._b{color:red}')).toBe('._a{color:red}._b{color:red}');
  });

  it('keeps declarations that differ in value or importance', () => {
    expect(transform('._a{color:red}._a{color:blue}._b{color:red!important}._b{color:red}')).toBe(
      '._a{color:red}._a{color:blue}._b{color:red!important}._b{color:red}'
    );
  });

  it('removes an earlier rule left with only comments', () => {
    expect(transform('._a{/* note */color:red}._a{color:red}')).toBe('._a{color:red}');
  });

  it('keeps the last of two identical at-rules', () => {
    expect(
      transform(
        '@media (min-width:500px){._a{color:red}}._b{color:blue}@media (min-width:500px){._a{color:red}}'
      )
    ).toBe('._b{color:blue}@media (min-width:500px){._a{color:red}}');
  });

  it('keeps at-rules whose contents differ', () => {
    expect(
      transform('@media (min-width:500px){._a{color:red}}@media (min-width:500px){._a{color:blue}}')
    ).toBe('@media (min-width:500px){._a{color:red}}@media (min-width:500px){._a{color:blue}}');
  });

  it('dedupes rules inside an at-rule', () => {
    expect(transform('@media (min-width:500px){._a{color:red}._a{color:red}}')).toBe(
      '@media (min-width:500px){._a{color:red}}'
    );
  });

  it('dedupes the contents of an at-rule before comparing it with earlier ones', () => {
    expect(
      transform('@media screen{._a{color:red}}@media screen{._a{color:red}._a{color:red}}')
    ).toBe('@media screen{._a{color:red}}');
  });

  it('keeps the last of two identical statement at-rules', () => {
    expect(transform('@import "a.css";@import "b.css";@import "a.css";')).toBe(
      '@import "b.css";@import "a.css";'
    );
  });

  it('keeps the last of two identical top-level declarations', () => {
    expect(transform('color:red;margin:0;color:red')).toBe('margin:0;color:red');
  });
});
