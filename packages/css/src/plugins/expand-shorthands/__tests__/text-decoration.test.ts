import postcss from 'postcss';

import { expandShorthands } from '../../expand-shorthands';

const transform = (css: TemplateStringsArray) => {
  const result = postcss([expandShorthands()]).process(css[0], {
    from: undefined,
  });

  return result.css;
};

describe('text decoration property expander', () => {
  it('should preserve unitless zero thickness', () => {
    const result = transform`text-decoration: underline 0;`;

    expect(result).toContain('text-decoration-thickness: 0;');
  });

  it('should expand text decoration single', () => {
    const result = transform`
      text-decoration: underline;
    `;

    expect(result).toMatchInlineSnapshot(`
      "
            text-decoration-color: currentColor;
            text-decoration-line: underline;
            text-decoration-style: solid;
          "
    `);
  });

  it('should expand text decoration line double', () => {
    const result = transform`
      text-decoration: underline overline;
    `;

    expect(result).toMatchInlineSnapshot(`
      "
            text-decoration-color: currentColor;
            text-decoration-line: overline underline;
            text-decoration-style: solid;
          "
    `);
  });

  it('should remove text decoration invalid double', () => {
    const result = transform`
      text-decoration: underline underline;
    `;

    expect(result).toMatchInlineSnapshot(`
      "
          "
    `);
  });

  it('should expand text decoration double', () => {
    const result = transform`
      text-decoration: underline red;
    `;

    expect(result).toMatchInlineSnapshot(`
      "
            text-decoration-color: red;
            text-decoration-line: underline;
            text-decoration-style: solid;
          "
    `);
  });

  it('should expand text decoration triple', () => {
    const result = transform`
      text-decoration: underline wavy red;
    `;

    expect(result).toMatchInlineSnapshot(`
      "
            text-decoration-color: red;
            text-decoration-line: underline;
            text-decoration-style: wavy;
          "
    `);
  });
  it('should expand text decoration with thickness', () => {
    const result = transform`
      text-decoration: underline wavy red 2px;
    `;

    expect(result).toMatchInlineSnapshot(`
      "
            text-decoration-color: red;
            text-decoration-line: underline;
            text-decoration-style: wavy;
            text-decoration-thickness: 2px;
          "
    `);
  });

  it('should expand text decoration with keyword thickness', () => {
    const result = transform`
      text-decoration: underline from-font;
    `;

    expect(result).toMatchInlineSnapshot(`
      "
            text-decoration-color: currentColor;
            text-decoration-line: underline;
            text-decoration-style: solid;
            text-decoration-thickness: from-font;
          "
    `);
  });

  it('should expand text decoration with function thickness', () => {
    const result = transform`
      text-decoration: underline calc(1px + 0.1em);
    `;

    expect(result).toMatchInlineSnapshot(`
      "
            text-decoration-color: currentColor;
            text-decoration-line: underline;
            text-decoration-style: solid;
            text-decoration-thickness: calc(1px + 0.1em);
          "
    `);
  });

  it('should expand text decoration with function color', () => {
    const result = transform`
      text-decoration: underline rgb(255, 0, 0);
    `;

    expect(result).toMatchInlineSnapshot(`
      "
            text-decoration-color: rgb(255, 0, 0);
            text-decoration-line: underline;
            text-decoration-style: solid;
          "
    `);
  });

  it('should expand text decoration with four values', () => {
    const result = transform`
      text-decoration: overline line-through green double;
    `;

    expect(result).toMatchInlineSnapshot(`
      "
            text-decoration-color: green;
            text-decoration-line: line-through overline;
            text-decoration-style: double;
          "
    `);
  });

  it('should remove text decoration invalid double thickness', () => {
    const result = transform`
      text-decoration: underline 1px 2px;
    `;

    expect(result).toMatchInlineSnapshot(`
      "
          "
    `);
  });
});
