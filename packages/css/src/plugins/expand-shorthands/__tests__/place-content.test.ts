import postcss from 'postcss';

import { expandShorthands } from '../../expand-shorthands';

const transform = (css: TemplateStringsArray) => {
  const result = postcss([expandShorthands()]).process(css[0], {
    from: undefined,
  });

  return result.css;
};

describe('place content property expander', () => {
  it.each(['left center', 'right start', 'safe left center', 'unsafe right end'])(
    'should reject the whole shorthand for invalid alignment in %s',
    (value) => {
      const result = postcss([expandShorthands()]).process(`place-content: ${value};`, {
        from: undefined,
      });

      expect(result.css).toBe('');
    }
  );

  it.each(['left', 'right', 'safe left', 'unsafe right'])(
    'should allow %s as explicit justification',
    (value) => {
      const result = postcss([expandShorthands()]).process(`place-content: center ${value};`, {
        from: undefined,
      });

      expect(result.css).toBe(`align-content: center;justify-content: ${value};`);
    }
  );

  it('should expand place content single', () => {
    const result = transform`
      place-content: center;
    `;

    expect(result).toMatchInlineSnapshot(`
      "
            align-content: center;
            justify-content: center;
          "
    `);
  });

  it('should expand place content double', () => {
    const result = transform`
      place-content: center start;
    `;

    expect(result).toMatchInlineSnapshot(`
      "
            align-content: center;
            justify-content: start;
          "
    `);
  });

  it('should remove node when invalid single', () => {
    const result = transform`
      place-content: left;
    `;

    expect(result).toMatchInlineSnapshot(`
      "
          "
    `);
  });
  it.each(['baseline', 'first baseline', 'last baseline'])(
    'should default justify-content to start for %s',
    (value) => {
      const result = postcss([expandShorthands()]).process(`place-content: ${value};`, {
        from: undefined,
      });

      expect(result.css).toBe(`align-content: ${value};justify-content: start;`);
    }
  );

  it('should expand place content baseline position double', () => {
    const result = transform`
      place-content: last baseline center;
    `;

    expect(result).toMatchInlineSnapshot(`
      "
            align-content: last baseline;
            justify-content: center;
          "
    `);
  });

  it('should expand place content overflow position single', () => {
    const result = transform`
      place-content: safe center;
    `;

    expect(result).toMatchInlineSnapshot(`
      "
            align-content: safe center;
            justify-content: safe center;
          "
    `);
  });

  it('should expand place content overflow position double', () => {
    const result = transform`
      place-content: unsafe end safe start;
    `;

    expect(result).toMatchInlineSnapshot(`
      "
            align-content: unsafe end;
            justify-content: safe start;
          "
    `);
  });

  it('should remove place content invalid triple', () => {
    const result = transform`
      place-content: center start end;
    `;

    expect(result).toMatchInlineSnapshot(`
      "
          "
    `);
  });
});
