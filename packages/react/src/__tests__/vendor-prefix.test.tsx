/** @jsxImportSource @compiled/react */
import { render } from '@testing-library/react';

describe('toHaveCompiledCss with vendor prefixed properties', () => {
  it('should match properties written in camel case', () => {
    const { getByText } = render(
      <div css={{ WebkitLineClamp: 2, msOverflowStyle: 'none' }}>hello</div>
    );

    expect(getByText('hello')).toHaveCompiledCss({
      WebkitLineClamp: '2',
      msOverflowStyle: 'none',
    });
  });
});
