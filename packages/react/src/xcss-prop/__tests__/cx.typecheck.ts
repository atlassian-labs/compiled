// eslint-disable-next-line import/no-extraneous-dependencies
import {
  createStrictAPI,
  cssMap,
  cx,
  type XCSSAllProperties,
  type XCSSAllPseudos,
  type XCSSProp,
} from '@compiled/react';
import { expectTypeOf } from 'expect-type';

const api = createStrictAPI<
  {
    color: 'red';
    backgroundColor: 'white';
    '&:hover': { color: 'blue' };
    '&:focus': { color: 'green' };
  },
  { media: 'screen' }
>();

type Wide = ReturnType<typeof api.XCSSProp<XCSSAllProperties, XCSSAllPseudos>>;
declare const wide: Wide;
declare const loose: XCSSProp<XCSSAllProperties, XCSSAllPseudos>;
const styles = cssMap({ base: { color: 'red' } });

expectTypeOf(api.cx(wide)).toEqualTypeOf<Wide>();
expectTypeOf(cx(loose, false, null, undefined)).toEqualTypeOf<typeof loose>();
expectTypeOf(cx(styles.base, false)).toEqualTypeOf<typeof styles.base | false>();

declare function acceptWide(style: Wide): void;
acceptWide({
  '&:hover': { color: 'blue', backgroundColor: 'white' },
  '&:focus': { color: 'green' },
  '&:active': { color: 'red' },
  '&::after': { color: 'red' },
  '@media screen': { '&:hover': { color: 'blue' } },
});
// @ts-expect-error -- hover overrides the base color
acceptWide({ '&:hover': { color: 'red' } });
// @ts-expect-error -- focus has a different override
acceptWide({ '&:focus': { color: 'blue' } });
// @ts-expect-error -- unconfigured pseudos use the base schema
acceptWide({ '&:active': { color: 'blue' } });
// @ts-expect-error -- media queries preserve pseudo overrides
acceptWide({ '@media screen': { '&:hover': { color: 'green' } } });

// @ts-expect-error -- invalid nested values must fail at the call itself
cx({ '&:hover': { color: 5 } });
// @ts-expect-error -- strict cx must reject invalid nested values too
api.cx(wide, { '&:focus': { color: 5 } });
// @ts-expect-error -- invalid top-level value
cx({ color: 5 });
// @ts-expect-error -- arbitrary selectors cannot be composed
cx({ color: 'red', selectors: {} });
// @ts-expect-error -- at-rule objects cannot be composed
cx({ color: 'red', '@media': {} });

declare function acceptColor(style: XCSSProp<'color', '&:hover'>): void;
acceptColor(cx(styles.base, { '&:hover': { color: 'red' } }));
// @ts-expect-error -- composition preserves disallowed properties in later arguments
acceptColor(cx(styles.base, { '&:hover': { backgroundColor: 'white' } }));

// An explicit empty key applies to the base, not to unconfigured pseudo classes.
const custom = createStrictAPI<{ color: 'red'; '': { color: 'blue' } }>();
declare function acceptRequired(
  style: ReturnType<
    typeof custom.XCSSProp<'color' | 'display', '&:hover', { requiredProperties: 'color' }>
  >
): void;
acceptRequired({ color: 'blue', '&:hover': { color: 'red' } });
// @ts-expect-error -- the base override does not apply to hover
acceptRequired({ color: 'blue', '&:hover': { color: 'blue' } });
// @ts-expect-error -- required properties also apply inside the pseudo
acceptRequired({ color: 'blue', '&:hover': { display: 'block' } });
