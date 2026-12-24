// eslint-disable-next-line import/no-extraneous-dependencies
import {
  createStrictAPI,
  cssMap as looseCssMap,
  cx,
  type CompiledStyles,
  type CSSProps,
  type XCSSAllProperties,
  type XCSSAllPseudos,
  type XCSSProp,
} from '@compiled/react';
import { expectTypeOf } from 'expect-type';

type TextToken = 'var(--ds-text)' | 'var(--ds-text-brand)';
type TextPressedToken = 'var(--ds-text-pressed)';
type BgToken = 'var(--ds-bg-neutral)' | 'var(--ds-bg-brand)';
type BgHoverToken = 'var(--ds-bg-neutral-hovered)';
type BgActiveToken = 'var(--ds-bg-neutral-pressed)';
type SpaceToken = 'var(--ds-space-100)' | 'var(--ds-space-200)';

interface StrictTokenSchema {
  color: TextToken;
  backgroundColor: BgToken;
  padding: SpaceToken;
  background: never;
  fontSize?: never;
  '&:hover': {
    backgroundColor: BgHoverToken;
  };
  '&:active': {
    backgroundColor: BgActiveToken;
    color: TextPressedToken;
  };
  '&:hover::after': {
    color: TextPressedToken;
  };
}

type AllowedMedia = '(min-width: 30rem)' | '(min-width: 64rem)';

const strictApi = createStrictAPI<StrictTokenSchema, { media: AllowedMedia }>();
const { css, cssMap, cx: strictCx, XCSSProp: StrictXCSSProp } = strictApi;

type FullXCSS = ReturnType<typeof StrictXCSSProp<XCSSAllProperties, XCSSAllPseudos>>;
type EffectiveFullXCSS = ReturnType<
  typeof StrictXCSSProp<Exclude<XCSSAllProperties, 'background' | 'fontSize'>, XCSSAllPseudos>
>;
type AllPropsNoPseudosXCSS = ReturnType<typeof StrictXCSSProp<XCSSAllProperties, never>>;
type SubsetColorHoverXCSS = ReturnType<typeof StrictXCSSProp<'color', '&:hover'>>;
type SubsetNoPseudosXCSS = ReturnType<typeof StrictXCSSProp<'color' | 'display', never>>;
type RequiredColorXCSS = ReturnType<
  typeof StrictXCSSProp<
    Exclude<XCSSAllProperties, 'background'>,
    '&:hover',
    { requiredProperties: 'color' }
  >
>;

// ============================================================================
// 1. Strict cssMap — positive & negative checks
// ============================================================================

const validStyles = cssMap({
  empty: {},
  base: {
    color: 'var(--ds-text)',
    backgroundColor: 'var(--ds-bg-neutral)',
    padding: 'var(--ds-space-100)',
    display: 'flex',
    '&:hover': {
      backgroundColor: 'var(--ds-bg-neutral-hovered)',
      color: 'var(--ds-text)',
    },
    '&:active': {
      backgroundColor: 'var(--ds-bg-neutral-pressed)',
      color: 'var(--ds-text-pressed)',
    },
    '&:hover::after': {
      color: 'var(--ds-text-pressed)',
    },
    '&:focus-visible': {
      color: 'var(--ds-text-brand)',
      backgroundColor: 'var(--ds-bg-brand)',
    },
    '&::before': {
      color: 'var(--ds-text)',
    },
    '@media (min-width: 30rem)': {
      padding: 'var(--ds-space-200)',
      '&:hover': {
        backgroundColor: 'var(--ds-bg-neutral-hovered)',
      },
    },
  },
  onlyColor: {
    color: 'var(--ds-text-brand)',
    '&:hover': {
      color: 'var(--ds-text)',
    },
    '@media (min-width: 64rem)': {
      color: 'var(--ds-text)',
      '&:hover': {
        color: 'var(--ds-text-brand)',
      },
    },
  },
  colorAndDisplay: {
    color: 'var(--ds-text)',
    display: 'grid',
  },
  withPadding: {
    padding: 'var(--ds-space-100)',
  },
  withFocus: {
    '&:focus': {
      color: 'var(--ds-text)',
    },
  },
});

const invalidStyles = cssMap({
  rawColor: {
    // @ts-expect-error -- raw color string must be rejected
    color: 'red',
  },
  rawBackgroundColor: {
    // @ts-expect-error -- raw hex backgroundColor must be rejected
    backgroundColor: '#ffffff',
  },
  rawPadding: {
    // @ts-expect-error -- raw padding must be rejected
    padding: '8px',
  },
  unknownProp: {
    // @ts-expect-error -- unknown CSS property must be rejected
    notARealCssProp: '123',
  },
  neverBlockedBackground: {
    // @ts-expect-error -- `background: never` must be rejected
    background: 'red',
  },
  optionalNeverBlockedFontSize: {
    // @ts-expect-error -- `fontSize?: never` must be rejected
    fontSize: '14px',
  },
  wrongHoverToken: {
    '&:hover': {
      // @ts-expect-error -- non-hovered bg token in &:hover must be rejected
      backgroundColor: 'var(--ds-bg-neutral)',
    },
  },
  wrongActiveToken: {
    '&:active': {
      // @ts-expect-error -- non-pressed text token in &:active must be rejected
      color: 'var(--ds-text)',
    },
  },
  wrongUnconfiguredPseudoToken: {
    '&:focus': {
      // @ts-expect-error -- hover token must be rejected in unconfigured &:focus
      backgroundColor: 'var(--ds-bg-neutral-hovered)',
    },
  },
  wrongChainedPseudoToken: {
    '&:hover::after': {
      // @ts-expect-error -- base token must be rejected in &:hover::after
      color: 'var(--ds-text)',
    },
  },
  disallowedMedia: {
    // @ts-expect-error -- unlisted media query must be rejected
    '@media (min-width: 999px)': {
      padding: 'var(--ds-space-100)',
    },
  },
  mediaObject: {
    // @ts-expect-error -- nested @media object must be rejected
    '@media': {
      screen: { color: 'var(--ds-text)' },
    },
  },
  nestedSelector: {
    // @ts-expect-error -- arbitrary nested selector must be rejected
    '& > div': {
      color: 'var(--ds-text)',
    },
  },
  selectorsKey: {
    // @ts-expect-error -- selectors escape hatch must be rejected
    selectors: {
      '&:not(:first-child)': { color: 'var(--ds-text)' },
    },
  },
  invalidInsideMedia: {
    '@media (min-width: 30rem)': {
      // @ts-expect-error -- raw token inside allowed @media must be rejected
      padding: '12px',
      '&:hover': {
        // @ts-expect-error -- non-hover token inside allowed @media &:hover must be rejected
        backgroundColor: 'var(--ds-bg-neutral)',
      },
    },
  },
});
void invalidStyles;

// Schema without media option must reject any @media query.
const noMediaApi = createStrictAPI<{ color: TextToken }>();
noMediaApi.cssMap({
  bad: {
    // @ts-expect-error -- no media queries configured
    '@media (min-width: 30rem)': {
      color: 'var(--ds-text)',
    },
  },
});

// ============================================================================
// 2. Strict css() — positive & negative checks
// ============================================================================

const validCss = css({
  color: 'var(--ds-text)',
  display: 'flex',
  '&:hover': {
    backgroundColor: 'var(--ds-bg-neutral-hovered)',
  },
  '@media (min-width: 30rem)': {
    padding: 'var(--ds-space-200)',
  },
});
expectTypeOf(validCss).toEqualTypeOf<CSSProps<unknown>>();

css({
  // @ts-expect-error -- raw color rejected in css()
  color: 'red',
  // @ts-expect-error -- never-blocked background rejected in css()
  background: 'red',
  '&:hover': {
    // @ts-expect-error -- base bg token rejected in &:hover
    backgroundColor: 'var(--ds-bg-neutral)',
  },
});
css({
  // @ts-expect-error -- unknown property rejected in css()
  notARealCssProp: '123',
});
css({
  // @ts-expect-error -- disallowed media query rejected in css()
  '@media (min-width: 999px)': {
    color: 'var(--ds-text)',
  },
});
css({
  // @ts-expect-error -- nested selector rejected in css()
  '& > span': {
    color: 'var(--ds-text)',
  },
});

// ============================================================================
// 3. XCSSProp — full, effective-full, subsets, required, weak-type & override safety
// ============================================================================

// Effective-full XCSSProp excluding schema-`never` properties matches FullXCSS.
expectTypeOf<FullXCSS>().toEqualTypeOf<EffectiveFullXCSS>();

declare function acceptFull(xcss?: FullXCSS): void;
declare function acceptEffectiveFull(xcss?: EffectiveFullXCSS): void;
declare function acceptAllPropsNoPseudos(xcss?: AllPropsNoPseudosXCSS): void;
declare function acceptSubsetColorHover(xcss?: SubsetColorHoverXCSS): void;
declare function acceptSubsetNoPseudos(xcss?: SubsetNoPseudosXCSS): void;
declare function acceptRequiredColor(xcss: RequiredColorXCSS): void;

// Positive cases
acceptFull(validStyles.empty);
acceptFull(validStyles.base);
acceptFull(false);
acceptFull(null);
acceptFull(undefined);
acceptFull({
  color: 'var(--ds-text)',
  '@media (min-width: 30rem)': {
    padding: 'var(--ds-space-100)',
    '&:hover': { backgroundColor: 'var(--ds-bg-neutral-hovered)' },
  },
});
acceptEffectiveFull(validStyles.base);
acceptAllPropsNoPseudos(validStyles.colorAndDisplay);
acceptSubsetColorHover(validStyles.onlyColor);
acceptSubsetNoPseudos(validStyles.colorAndDisplay);
acceptRequiredColor(validStyles.onlyColor);
acceptRequiredColor({
  color: 'var(--ds-text)',
  '&:hover': { color: 'var(--ds-text-brand)' },
});

// Negative cases: css() output cannot be passed to XCSSProp
// @ts-expect-error -- css() return value is not assignable to XCSSProp
acceptFull(validCss);

// Negative cases: loose cssMap violations rejected by strict XCSSProp
const looseStyles = looseCssMap({
  hasBackground: { background: 'red' },
  hasRawColor: { color: 'red' },
  hasLooseMedia: { '@media (min-width: 30rem)': { color: 'var(--ds-text)' } },
  hasSelectors: { selectors: { '& > div': { color: 'var(--ds-text)' } } },
  hasMediaObj: { '@media': { screen: { color: 'var(--ds-text)' } } },
  hasOnlyArbitrary: { WebkitLineClamp: 2 },
  validStrictToken: { color: 'var(--ds-text)' },
});

// @ts-expect-error -- background is never in strict schema
acceptFull(looseStyles.hasBackground);
// @ts-expect-error -- background is never in effective-full strict XCSSProp
acceptEffectiveFull(looseStyles.hasBackground);
// @ts-expect-error -- raw color rejected by strict XCSSProp
acceptFull(looseStyles.hasRawColor);
// @ts-expect-error -- loose media query remapped to '@media [loose]' is blocked in strict mode
acceptFull(looseStyles.hasLooseMedia);
// @ts-expect-error -- selectors blocked in strict XCSSProp
acceptFull(looseStyles.hasSelectors);
// @ts-expect-error -- @media object blocked in strict XCSSProp
acceptFull(looseStyles.hasMediaObj);
// @ts-expect-error -- weak-type check rejects objects with no overlapping properties
acceptFull(looseStyles.hasOnlyArbitrary);
acceptFull(looseStyles.validStrictToken);

// Negative cases: narrow subsets enforce strict property & pseudo restrictions
// @ts-expect-error -- padding not allowed in SubsetColorHoverXCSS
acceptSubsetColorHover(validStyles.withPadding);
// @ts-expect-error -- &:focus not allowed in SubsetColorHoverXCSS
acceptSubsetColorHover(validStyles.withFocus);
// @ts-expect-error -- &:hover not allowed in AllPropsNoPseudosXCSS
acceptAllPropsNoPseudos(validStyles.onlyColor);
// @ts-expect-error -- &:hover not allowed in SubsetNoPseudosXCSS
acceptSubsetNoPseudos(validStyles.onlyColor);
// @ts-expect-error -- padding not allowed in SubsetNoPseudosXCSS
acceptSubsetNoPseudos(validStyles.withPadding);

// Negative cases: requiredProperties enforced at top-level and inside pseudos
// @ts-expect-error -- missing required color
acceptRequiredColor({});
acceptRequiredColor({
  color: 'var(--ds-text)',
  // @ts-expect-error -- missing required color inside &:hover
  '&:hover': { backgroundColor: 'var(--ds-bg-neutral-hovered)' },
});

// Soundness guard: if a schema blocks `background: never` at root but overrides it
// inside `&:hover`, excluding `background` must NOT take the fast-path.
const overrideNeverApi = createStrictAPI<{
  background: never;
  '&:hover': { background: 'var(--ds-bg-hover)' };
}>();
declare function acceptOverrideAll(
  xcss: ReturnType<typeof overrideNeverApi.XCSSProp<XCSSAllProperties, XCSSAllPseudos>>
): void;
declare function acceptOverrideNoBg(
  xcss: ReturnType<
    typeof overrideNeverApi.XCSSProp<Exclude<XCSSAllProperties, 'background'>, XCSSAllPseudos>
  >
): void;
acceptOverrideAll({ '&:hover': { background: 'var(--ds-bg-hover)' } });
acceptOverrideNoBg({
  '&:hover': {
    // @ts-expect-error -- background was explicitly excluded from allowed properties
    background: 'var(--ds-bg-hover)',
  },
});

// Soundness guard: loose XCSSProp excluding `background` must still reject `background`.
declare function acceptLooseNoBg(
  xcss: XCSSProp<Exclude<XCSSAllProperties, 'background'>, XCSSAllPseudos>
): void;
// @ts-expect-error -- background is disallowed in loose subset XCSSProp
acceptLooseNoBg(looseStyles.hasBackground);

// ============================================================================
// 4. cx() forwarding & rejection
// ============================================================================

declare const flag: boolean;
declare const fullProp: FullXCSS;
declare const effectiveFullProp: EffectiveFullXCSS;
declare const subsetProp: SubsetColorHoverXCSS;

acceptFull(strictCx(validStyles.empty, validStyles.base, flag && validStyles.onlyColor, fullProp));
acceptEffectiveFull(strictCx(validStyles.base, flag && fullProp, effectiveFullProp));
acceptSubsetColorHover(strictCx(validStyles.onlyColor, flag && subsetProp));
acceptSubsetColorHover(cx(validStyles.onlyColor, false, null, undefined));

// @ts-expect-error -- cx propagates disallowed padding to subset consumer
acceptSubsetColorHover(strictCx(validStyles.onlyColor, flag && validStyles.withPadding));
// @ts-expect-error -- cx propagates disallowed &:focus to subset consumer
acceptSubsetColorHover(strictCx(validStyles.onlyColor, flag && validStyles.withFocus));

// @ts-expect-error -- raw string rejected by cx
strictCx('not-a-style');
// @ts-expect-error -- number rejected by cx
strictCx(123);
// @ts-expect-error -- invalid nested value rejected at cx call
strictCx(validStyles.base, { '&:hover': { color: 5 } });

// ============================================================================
// 5. CompiledStyles annotation interop & loose cssMap nesting
// ============================================================================

const explicitCompiled: CompiledStyles<{ color: TextToken }> = validStyles.onlyColor;
acceptSubsetColorHover(explicitCompiled);

const nestedLoose = looseCssMap({
  nested: {
    color: 'red',
    '&:hover': {
      '&:focus': {
        color: 'blue',
      },
    },
    '@media': {
      screen: {
        '@supports': {
          '(display: grid)': {
            display: 'grid',
          },
        },
      },
    },
  },
});
declare function acceptLooseAll(xcss: XCSSProp<XCSSAllProperties, XCSSAllPseudos>): void;
acceptLooseAll(looseStyles.hasLooseMedia);
acceptLooseAll(looseStyles.validStrictToken);

// ReturnType<typeof cssMap> must accept cssMap() calls both without and with loose @media,
// while concrete loose @media and ReturnType<typeof cssMap> entries remain rejected by strict XCSSProp.
const looseReturnType: ReturnType<typeof looseCssMap> = looseCssMap({
  c0: { backgroundColor: 'red' },
});
const looseReturnTypeWithMedia: ReturnType<typeof looseCssMap> = looseCssMap({
  c0: {
    color: 'red',
    '@media (min-width: 30rem)': {
      color: 'blue',
    },
  },
});
// @ts-expect-error -- loose @media object is rejected by strict XCSSProp
acceptFull(looseStyles.hasLooseMedia);
// @ts-expect-error -- ReturnType<typeof cssMap> entry is rejected by strict XCSSProp
acceptFull(looseReturnType.c0);

// Generic variance-probe regression guard: calling a generic function whose props carry
// XCSSProp / strict XCSSProp must infer T cleanly without excessive complexity.
interface GenericLooseProps<T> {
  value: T;
  xcss?: XCSSProp<XCSSAllProperties, XCSSAllPseudos>;
}
interface GenericStrictProps<T> {
  value: T;
  xcss?: FullXCSS;
}
interface GenericEffectiveFullProps<T> {
  value: T;
  xcss?: EffectiveFullXCSS;
}
declare function inferGenericLoose<T>(props: GenericLooseProps<T>): T;
declare function inferGenericStrict<T>(props: GenericStrictProps<T>): T;
declare function inferGenericEffectiveFull<T>(props: GenericEffectiveFullProps<T>): T;

const inferredLoose: string = inferGenericLoose({
  value: 'a',
  xcss: looseStyles.validStrictToken,
});
const inferredStrict: string = inferGenericStrict({
  value: 'a',
  xcss: fullProp,
});
const inferredEffectiveFull: string = inferGenericEffectiveFull({
  value: 'a',
  xcss: effectiveFullProp,
});

void nestedLoose;
void looseReturnTypeWithMedia;
void inferredLoose;
void inferredStrict;
void inferredEffectiveFull;
