/** @jsxImportSource @compiled/react */
// This test belongs in @compiled/jest - but can't be placed there due to a circular dependency.
// eslint-disable-next-line import/no-extraneous-dependencies
import { cssMap, styled } from '@compiled/react';
import { render } from '@testing-library/react';

describe('toHaveCompliedCss', () => {
  it('should detect styles', () => {
    const { getByText } = render(
      <div
        css={{
          fontSize: '12px',
        }}>
        hello world
      </div>
    );

    expect(getByText('hello world')).toHaveCompiledCss('font-size', '12px');
  });

  it('matches stylesheet rules on a DOM clone without React metadata', () => {
    const { getByText } = render(
      <div css={{ color: 'blue', ':hover': { color: 'red' } }}>hello world</div>
    );
    const clone = getByText('hello world').cloneNode(true);

    expect(clone).toHaveCompiledCss('color', 'blue');
    expect(clone).toHaveCompiledCss('color', 'red', { target: ':hover' });
    expect(clone).not.toHaveCompiledCss('color', 'red');
  });

  it('matches static styles before React hydrates the element', () => {
    const { getByText } = render(
      <div
        dangerouslySetInnerHTML={{
          __html: '<style data-cmpld>.ssr{color:green}</style><span class="ssr">server</span>',
        }}
      />
    );
    const element = getByText('server');
    Object.assign(element, { trackingId: 'server' });

    expect(element).toHaveCompiledCss({ color: 'green' });
    expect(element).not.toHaveCompiledCss('color', 'blue');
  });

  it('should detect styles (SVG)', () => {
    const { getByText } = render(
      <svg
        css={{
          fontSize: '12px',
        }}>
        hello world
      </svg>
    );

    expect(getByText('hello world')).toHaveCompiledCss('font-size', '12px');
  });

  it('should detect missing styles', () => {
    const { getByText } = render(<div css={{ fontSize: '12px' }}>hello world</div>);

    expect(getByText('hello world')).not.toHaveCompiledCss('color', 'blue');
  });

  it('should detect multiple styles', () => {
    const { getByText } = render(<div css={{ fontSize: '12px', color: 'blue' }}>hello world</div>);

    expect(getByText('hello world')).toHaveCompiledCss({
      fontSize: '12px',
      color: 'blue',
    });
  });

  it('matches multiple properties only on the requested target', () => {
    const { getByText } = render(
      <div css={{ color: 'blue', ':hover': { color: 'red', fontSize: 14 } }}>hello world</div>
    );
    const el = getByText('hello world');

    expect(el).toHaveCompiledCss({ color: 'red', fontSize: '14px' }, { target: ':hover' });
    expect(el).not.toHaveCompiledCss({ color: 'blue' }, { target: ':hover' });
  });

  it('does not match base properties when a media filter is supplied', () => {
    const { getByText } = render(
      <div css={{ color: 'blue', '@media print': { color: 'black' } }}>hello world</div>
    );
    const el = getByText('hello world');

    expect(el).not.toHaveCompiledCss({ color: 'blue' }, { media: 'print' });
    expect(el).toHaveCompiledCss({ color: 'black' }, { media: 'print' });
  });

  it('should detect single missing styles', () => {
    const { getByText } = render(<div css={{ fontSize: '12px', color: 'blue' }}>hello world</div>);

    expect(getByText('hello world')).not.toHaveCompiledCss({
      zindex: '9999',
    });
  });

  it('should detect multiple missing styles', () => {
    const { getByText } = render(<div css={{ fontSize: '12px', color: 'blue' }}>hello world</div>);

    expect(getByText('hello world')).not.toHaveCompiledCss({
      backgroundColor: 'yellow',
      zindex: '9999',
    });
  });

  it('should detect evaluated rule from array styles', () => {
    const base = { color: 'blue' };
    const next = ` font-size: 15px; `;

    const { getByText } = render(<div css={[base, next]}>hello world</div>);

    expect(getByText('hello world')).toHaveCompiledCss('font-size', '15px');
    expect(getByText('hello world')).toHaveCompiledCss('color', 'blue');
  });

  it('should find styles composed from multiple sources', () => {
    const StyledDiv = styled.div`
      font-size: 12px;
    `;

    const { getByText } = render(<StyledDiv css={{ fontSize: 14 }}>Hello world</StyledDiv>);

    expect(getByText('Hello world')).toHaveCompiledCss('font-size', '14px');
  });

  it('should find multiple styles composed from multiple sources', () => {
    const StyledDiv = styled.div`
      color: yellow;
      background-color: red;
    `;

    const { getByText } = render(<StyledDiv css={{ color: 'blue' }}>Hello world</StyledDiv>);

    expect(getByText('Hello world')).toHaveCompiledCss({
      backgroundColor: 'red',
      color: 'blue',
    });
  });

  it('should match styles with target:hover', () => {
    const { getByText } = render(
      <div
        css={{
          fontSize: '12px',
          ':hover': {
            transform: 'scale(2)',
          },
        }}>
        hello world
      </div>
    );
    const el = getByText('hello world');
    expect(el).toHaveCompiledCss('transform', 'scale(2)', { target: ':hover' });
    expect(el).not.toHaveCompiledCss('transform', 'scale(2)');
  });

  it('matches a hover rule when the element satisfies the nesting target context', () => {
    const { getByText } = render(<div css={{ '&:hover': { color: 'red' } }}>hello world</div>);
    const el = getByText('hello world');

    expect(el).toHaveCompiledCss('color', 'red', { target: 'body &:hover' });
    expect(el).toHaveCompiledCss({ color: 'red' }, { target: '&:hover' });
    expect(el).not.toHaveCompiledCss('color', 'red', { target: 'aside &:hover' });
    expect(el).not.toHaveCompiledCss('color', 'red', { target: 'body > &:hover' });
    expect(el).not.toHaveCompiledCss('color', 'red', { target: '& :hover' });
    expect(el).not.toHaveCompiledCss('color', 'blue', { target: 'body &:hover' });
  });

  it('matches an explicitly scoped rule inside its ancestor', () => {
    const { getByText } = render(
      <section>
        <div css={{ 'section > &:hover': { color: 'blue' } }}>inside</div>
      </section>
    );
    const el = getByText('inside');
    const target = 'section > &:hover';

    expect(el).toHaveCompiledCss('color', 'blue', { target });
    expect(el.cloneNode(true)).not.toHaveCompiledCss('color', 'blue', { target });
  });

  it.each(['& + &', ':is(&)', '&:hover, &:focus'])(
    'reports an unsupported nesting target even in a negated assertion: %s',
    (target) => {
      const el = document.createElement('div');
      expect(() => expect(el).not.toHaveCompiledCss('color', 'red', { target })).toThrow(
        'Expected one top-level nesting selector'
      );
    }
  );

  it('accepts a literal ampersand in an attribute selector', () => {
    const { getByText } = render(
      <div>
        <style>{'.example[data-name="a&b"]{color:red}'}</style>
        <span className="example" data-name="a&b">
          hello world
        </span>
      </div>
    );

    expect(getByText('hello world')).toHaveCompiledCss(
      { color: 'red' },
      { target: '[data-name="a&b"]' }
    );
  });

  it('should match styles with target', () => {
    const { getByText } = render(
      <div
        css={{
          fontSize: '12px',
          ':hover': {
            transform: 'scale(2)',
          },
          ':active': {
            color: 'blue',
          },
        }}>
        hello world
      </div>
    );
    const el = getByText('hello world');
    expect(el).not.toHaveCompiledCss('color', 'blue', { target: ':hover' });
    expect(el).not.toHaveCompiledCss('transform', 'scale(2)');
    expect(el).not.toHaveCompiledCss('transform', 'scale(2)', { target: ':active' });
    expect(el).toHaveCompiledCss('transform', 'scale(2)', { target: ':hover' });
    expect(el).toHaveCompiledCss('color', 'blue', { target: ':active' });
  });

  it('should match camelCase css vars', () => {
    const styles = cssMap({ root: { '--myCamelVar': 'red' } });

    const { getByText } = render(<div css={styles.root}>hello world</div>);

    expect(getByText('hello world')).toHaveCompiledCss('--myCamelVar', 'red');
  });

  it('should match kebab-case css vars', () => {
    const styles = cssMap({ root: { '--my-kebab-var': 'green' } });

    const { getByText } = render(<div css={styles.root}>hello world</div>);

    expect(getByText('hello world')).toHaveCompiledCss('--my-kebab-var', 'green');
  });

  it('should match styles with media', () => {
    const { getByText } = render(
      <div
        css={{
          color: 'green',
          '@media screen': {
            color: 'yellow',
          },
        }}>
        hello world
      </div>
    );
    const el = getByText('hello world');
    expect(el).toHaveCompiledCss('color', 'green');
    expect(el).toHaveCompiledCss('color', 'yellow', { media: 'screen' });
    // without narrowing to media -> screen
    expect(el).not.toHaveCompiledCss('color', 'yellow');
  });

  it('should match styles with media and target', () => {
    const { getByText } = render(
      <div
        css={{
          color: 'green',
          '@media screen': {
            color: 'yellow',
            ':hover': {
              background: 'red',
            },
          },
        }}>
        hello world
      </div>
    );
    const el = getByText('hello world');
    expect(el).toHaveCompiledCss('background-color', 'red', { media: 'screen', target: ':hover' });
    expect(el).toHaveCompiledCss({ backgroundColor: 'red' }, { media: 'screen', target: ':hover' });
    expect(el).not.toHaveCompiledCss({ backgroundColor: 'red' }, { media: 'screen' });
    expect(el).not.toHaveCompiledCss({ backgroundColor: 'red' }, { target: ':hover' });
  });

  it('should match styles with media nested inside class', () => {
    const { getByText } = render(
      <div
        css={{
          '@media (min-width: 2px)': {
            color: 'blue',
            '@media (min-width: 1px)': {
              color: 'red',
            },
          },
        }}>
        hello world
      </div>
    );
    const el = getByText('hello world');
    expect(el).toHaveCompiledCss('color', 'blue', { media: '(min-width: 2px)' });
    expect(el).toHaveCompiledCss('color', 'red', { media: '(min-width: 1px)' });
  });

  it('should not throw when styles contain @container', () => {
    const { getByText } = render(
      <div
        css={{
          color: 'green',
          '@media (min-width: 2px)': {
            color: 'blue',
            '@container (width > 400px)': {
              color: 'red',
            },
          },
        }}>
        hello world
      </div>
    );
    const el = getByText('hello world');
    expect(el).toHaveCompiledCss('color', 'green');
    expect(el).toHaveCompiledCss('color', 'blue', { media: '(min-width: 2px)' });
    // styles inside the container query are not matched without narrowing to it
    expect(el).not.toHaveCompiledCss('color', 'red');
    expect(el).not.toHaveCompiledCss('color', 'red', { media: '(min-width: 2px)' });
  });

  it('should not throw when styles contain @starting-style', () => {
    const { getByText } = render(
      <div
        css={{
          opacity: 1,
          '@media (min-width: 2px)': {
            color: 'blue',
            '@starting-style': {
              opacity: 0,
            },
          },
        }}>
        hello world
      </div>
    );
    const el = getByText('hello world');
    expect(el).toHaveCompiledCss('opacity', '1');
    expect(el).toHaveCompiledCss('color', 'blue', { media: '(min-width: 2px)' });
    // styles inside @starting-style are not matched as regular styles
    expect(el).not.toHaveCompiledCss('opacity', '0');
    expect(el).not.toHaveCompiledCss('opacity', '0', { media: '(min-width: 2px)' });
  });

  it('should match complicated direct ancestors', () => {
    const { getByText } = render(
      <div
        css={`
          > :first-child {
            color: red;
          }
        `}>
        hello world
      </div>
    );

    const el = getByText('hello world');
    expect(el).toHaveCompiledCss('color', 'red', { target: '> :first-child' });
  });
});
