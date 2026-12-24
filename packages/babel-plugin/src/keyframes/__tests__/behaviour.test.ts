import { transform } from '../../test-utils';

describe('Keyframes', () => {
  describe('Babel-transformed template literals in style objects', () => {
    const compileAnimation = (animation: string) =>
      transform(`
        import { css, keyframes } from '@compiled/react';
        const fade = keyframes({ from: { opacity: 0 }, to: { opacity: 1 } });
        const float = keyframes({ from: { top: 0 }, to: { top: '10px' } });
        const Example = ({ duration }) => <div css={css({ animation: ${animation} })} />;
      `);

    it('emits both keyframe rules and uses their names in the original order', () => {
      const expected = compileAnimation('`${fade} ease-in-out, ${float} ease`');
      const actual = compileAnimation('"".concat(fade, " ease-in-out, ").concat(float, " ease")');

      expect(expected.match(/@keyframes /g)).toHaveLength(2);
      expect(actual).toBe(expected);
    });

    it('keeps a runtime duration alongside an extracted keyframe', () => {
      const expected = compileAnimation('`${fade} ${duration}ms`');
      const actual = compileAnimation('"".concat(fade, " ").concat(duration, "ms")');

      expect(expected).toContain('@keyframes ');
      expect(expected).toContain('var(--');
      expect(actual).toBe(expected);
    });

    it.each([
      '"ease ".concat(duration)',
      'duration.concat(" ease")',
      '"ease ".concat(...duration)',
    ])('preserves the runtime concat call for %s', (animation) => {
      const actual = compileAnimation(animation);

      expect(actual).toContain(animation);
      expect(actual).toContain('animation:var(--');
    });
  });

  it('places classes in given order when static styles precede keyframes expression', () => {
    const actual = transform(`
      import { styled, keyframes } from '@compiled/react';

      const animation = keyframes\`
        from { top: 0; }
        to { top: 100px; }
      \`;

      const ListItem = styled.div\`
        font-size: 20px;
        border-radius: 3px;
        animation: \${animation};
      \`;
    `);

    expect(actual).toIncludeMultiple([
      '._4ya3eESPN1{font-size:20px}',
      '._0bjKvD4Y4b{border-radius:3px}',
      '._2fBhteNtNN{animation:kfwl3rt}',
      '{ax(["_0bjKvD4Y4b _2fBhteNtNN _4ya3eESPN1", __cmplp.className])}',
    ]);
  });

  it('places classes in given order when keyframes expression precedes static styles', () => {
    const actual = transform(`
      import { styled, keyframes } from '@compiled/react';

      const animation = keyframes({
        from: { top: 0 },
        to: { top: '100px' },
      });

      const ListItem = styled.div\`
        animation: \${animation};
        font-size: 20px;
        border-radius: 3px;
      \`;
    `);

    expect(actual).toIncludeMultiple([
      '._2fBhteVXta{animation:kvif0b9}',
      '._4ya3eESPN1{font-size:20px}',
      '._0bjKvD4Y4b{border-radius:3px}',
      '{ax(["_2fBhteVXta _0bjKvD4Y4b _4ya3eESPN1", __cmplp.className])}',
    ]);
  });

  it('evaluates any expressions that precede a keyframes expression', () => {
    const actual = transform(`
      import { styled, keyframes } from '@compiled/react';

      const color = 'red';

      const animation = keyframes\`
        from { top: 0; }
        to { top: 100px; }
      \`;

      const ListItem = styled.div\`
        color: \${color};
        animation: \${animation};
      \`;
    `);

    expect(actual).toIncludeMultiple([
      '._1UtDYzGowl{color:red}',
      '._2fBhteNtNN{animation:kfwl3rt}',
      '{ax(["_2fBhteNtNN _1UtDYzGowl", __cmplp.className])}',
    ]);
  });

  it('evaluates keyframes expression when it precedes another expression', () => {
    const actual = transform(`
      import { styled, keyframes } from '@compiled/react';

      const color = 'red';

      const animation = keyframes\`
        from { top: 0; }
        to { top: 100px; }
      \`;

      const ListItem = styled.div\`
        animation: \${animation};
        color: \${color};
      \`;
    `);

    expect(actual).toIncludeMultiple([
      '._2fBhteNtNN{animation:kfwl3rt}',
      '._1UtDYzGowl{color:red}',
      '{ax(["_2fBhteNtNN _1UtDYzGowl", __cmplp.className])}',
    ]);
  });
});
