import { kebabCase } from '../kebab-case';

describe('kebabCase', () => {
  it('should convert camel case to kebab case', () => {
    expect(kebabCase('backgroundColor')).toBe('background-color');
  });

  it('should add the leading dash to vendor prefixed properties', () => {
    expect(kebabCase('WebkitLineClamp')).toBe('-webkit-line-clamp');
    expect(kebabCase('MozAppearance')).toBe('-moz-appearance');
    expect(kebabCase('msOverflowStyle')).toBe('-ms-overflow-style');
  });
});
