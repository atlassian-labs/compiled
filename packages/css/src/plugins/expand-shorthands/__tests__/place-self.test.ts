import postcss from 'postcss';

import { expandShorthands } from '../../expand-shorthands';

const transform = (css: TemplateStringsArray) => {
  const result = postcss([expandShorthands()]).process(css[0], {
    from: undefined,
  });

  return result.css;
};

describe('place self property expander', () => {
  it('should expand place self single', () => {
    const result = transform`
      place-self: start;
    `;

    expect(result).toMatchInlineSnapshot(`
      "
            align-self: start;
            justify-self: start;
          "
    `);
  });

  it('should expand place self double', () => {
    const result = transform`
      place-self: start end;
    `;

    expect(result).toMatchInlineSnapshot(`
      "
            align-self: start;
            justify-self: end;
          "
    `);
  });
  it('should expand place self baseline position single', () => {
    const result = transform`
      place-self: first baseline;
    `;

    expect(result).toMatchInlineSnapshot(`
      "
            align-self: first baseline;
            justify-self: first baseline;
          "
    `);
  });

  it('should expand place self reversed baseline position single', () => {
    const result = transform`
      place-self: baseline last;
    `;

    expect(result).toMatchInlineSnapshot(`
      "
            align-self: baseline last;
            justify-self: baseline last;
          "
    `);
  });

  it('should expand place self overflow position single', () => {
    const result = transform`
      place-self: safe center;
    `;

    expect(result).toMatchInlineSnapshot(`
      "
            align-self: safe center;
            justify-self: safe center;
          "
    `);
  });

  it('should expand place self overflow position double', () => {
    const result = transform`
      place-self: unsafe end safe start;
    `;

    expect(result).toMatchInlineSnapshot(`
      "
            align-self: unsafe end;
            justify-self: safe start;
          "
    `);
  });

  it('should remove place self invalid triple', () => {
    const result = transform`
      place-self: center start end;
    `;

    expect(result).toMatchInlineSnapshot(`
      "
          "
    `);
  });
});
