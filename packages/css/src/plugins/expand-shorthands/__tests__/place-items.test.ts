import postcss from 'postcss';

import { expandShorthands } from '../../expand-shorthands';

const transform = (css: TemplateStringsArray) => {
  const result = postcss([expandShorthands()]).process(css[0], {
    from: undefined,
  });

  return result.css;
};

describe('place items property expander', () => {
  it('should expand place items single', () => {
    const result = transform`
      place-items: center;
    `;

    expect(result).toMatchInlineSnapshot(`
      "
            align-items: center;
            justify-items: center;
          "
    `);
  });

  it('should expand place items double', () => {
    const result = transform`
      place-items: auto center;
    `;

    expect(result).toMatchInlineSnapshot(`
      "
            align-items: auto;
            justify-items: center;
          "
    `);
  });
  it('should expand place items baseline position single', () => {
    const result = transform`
      place-items: first baseline;
    `;

    expect(result).toMatchInlineSnapshot(`
      "
            align-items: first baseline;
            justify-items: first baseline;
          "
    `);
  });

  it('should expand place items reversed baseline position single', () => {
    const result = transform`
      place-items: baseline last;
    `;

    expect(result).toMatchInlineSnapshot(`
      "
            align-items: baseline last;
            justify-items: baseline last;
          "
    `);
  });

  it('should expand place items overflow position single', () => {
    const result = transform`
      place-items: safe center;
    `;

    expect(result).toMatchInlineSnapshot(`
      "
            align-items: safe center;
            justify-items: safe center;
          "
    `);
  });

  it('should expand place items overflow position double', () => {
    const result = transform`
      place-items: unsafe end safe start;
    `;

    expect(result).toMatchInlineSnapshot(`
      "
            align-items: unsafe end;
            justify-items: safe start;
          "
    `);
  });

  it('should remove place items invalid triple', () => {
    const result = transform`
      place-items: center start end;
    `;

    expect(result).toMatchInlineSnapshot(`
      "
          "
    `);
  });

  it('should expand place items legacy double', () => {
    const result = transform`
      place-items: center legacy left;
    `;

    expect(result).toMatchInlineSnapshot(`
      "
            align-items: center;
            justify-items: legacy left;
          "
    `);
  });

  it('should expand place items lone legacy', () => {
    const result = transform`
      place-items: center legacy;
    `;

    expect(result).toMatchInlineSnapshot(`
      "
            align-items: center;
            justify-items: legacy;
          "
    `);
  });
});
