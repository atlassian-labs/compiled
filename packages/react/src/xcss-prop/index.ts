import type * as CSS from 'csstype';

import type {
  SchemaBaseStyle,
  SchemaMediaQueries,
  SchemaPseudoStyle,
  SchemaStyleLeaf,
  SchemaStyles,
  SchemaTopStyle,
  StrictStyleRecord,
} from '../create-strict-api/types.js';
import { ax } from '../runtime.js';
import type {
  CSSPseudos,
  CSSPseudoElements,
  StrictCSSProperties,
  AllCSSPseudoClasses,
} from '../types.js';

type MarkAsRequired<T extends StrictStyleRecord, K extends keyof StrictCSSProperties> = [
  K
] extends [never]
  ? T
  : T & { [P in K]-?: T[P] };

type XCSSSubsetValue<
  TAllowedProperties extends keyof StrictCSSProperties,
  TSource extends StrictStyleRecord
> = {
  [Q in keyof StrictCSSProperties]: Q extends TAllowedProperties ? TSource[Q] : never;
};

type XCSSPseudoSubset<
  TAllowedProperties extends keyof StrictCSSProperties,
  TAllowedPseudos extends CSSPseudos,
  TRequiredKey extends keyof StrictCSSProperties,
  TSchema,
  TBase extends StrictStyleRecord,
  TBaseValue,
  TTopValue,
  TIsAllProps extends boolean
> = [TAllowedPseudos] extends [never]
  ? { [Q in CSSPseudos]?: never }
  : {
      [Q in CSSPseudos]?: Q extends TAllowedPseudos
        ? Q extends AllCSSPseudoClasses & keyof TSchema
          ? MarkAsRequired<
              TIsAllProps extends true
                ? SchemaPseudoStyle<TSchema, Q, TBase>
                : XCSSSubsetValue<TAllowedProperties, SchemaPseudoStyle<TSchema, Q, TBase>>,
              TRequiredKey
            >
          : Q extends CSSPseudoElements
          ? TTopValue
          : TBaseValue
        : never;
    };

type WithMediaQueries<TBody, TAllowedMediaQueries extends string, TMediaLeaf> = [
  TAllowedMediaQueries
] extends [never]
  ? TBody
  : TBody & SchemaMediaQueries<TAllowedMediaQueries, TMediaLeaf>;

type KeysOfUnion<T> = T extends unknown ? keyof T : never;

type SchemaOverriddenKeys<TSchema> = KeysOfUnion<
  NonNullable<TSchema[(AllCSSPseudoClasses | '') & keyof TSchema]>
>;

type SchemaNeverProperties<TSchema> = [keyof TSchema] extends [never]
  ? never
  : {
      [K in keyof TSchema & keyof StrictCSSProperties]: [TSchema[K]] extends [undefined]
        ? K extends SchemaOverriddenKeys<TSchema>
          ? never
          : K
        : never;
    }[keyof TSchema & keyof StrictCSSProperties];

type IsAllEffectiveProperties<TAllowedProperties extends keyof StrictCSSProperties, TSchema> = [
  XCSSAllProperties
] extends [TAllowedProperties]
  ? true
  : [XCSSAllProperties] extends [TAllowedProperties | SchemaNeverProperties<TSchema>]
  ? true
  : false;

/**
 * These APIs we don't want to allow to be passed through the `xcss` prop but we also
 * must declare them so the (lack-of a) excess property check doesn't bite us and allow
 * unexpected values through.
 */
type BlockedRules<TMode extends 'loose' | 'strict'> = {
  // To ensure styles that aren't allowed through XCSS prop strict APIs we block any
  // loose media queries from being passed through as we can't ensure they're correct.
  '@media [loose]'?: TMode extends 'loose' ? any : never;
  selectors?: never;
} & {
  // We also block all type level at rule "objects" that are present on cssMap.
  [Q in CSS.AtRules]?: never;
};

/**
 * Represents styles returned by Compiled APIs such as `cssMap()`.
 * Kept as a lightweight pass-through alias to avoid recursive conditional mapped
 * types and leaf intersections on every declared style rule.
 */
export type CompiledStyles<TObject> = TObject;

/**
 * Please think twice before using this type, you're better off declaring explicitly
 * what your API should be, for example only defining `"color"`.
 *
 * Use in conjunction with {@link XCSSProp} to allow all properties to be given to
 * your component.
 */
export type XCSSAllProperties = keyof StrictCSSProperties;

/**
 * Please think twice before using this type, you're better off declaring explicitly
 * what your API should be, for example not allowing any pseudos at all using the
 * `never` type.
 *
 * Use in conjunction with {@link XCSSProp} to allow all pseudos to be given to
 * your component.
 */
export type XCSSAllPseudos = CSSPseudos;

/**
 * ## XCSSProp
 *
 * Declare styles your component takes with all other styles marked as violations
 * by the TypeScript compiler. There are two primary use cases for xcss prop:
 *
 * - safe style overrides
 * - inverting style declarations
 *
 * Interverting style declarations is interesting for platform teams as
 * it means products only pay for styles they use as they're now the ones who declare
 * the styles!
 *
 * The {@link XCSSProp} type has generics two of which must be defined — use to explicitly
 * set want you to maintain as API. Use {@link XCSSAllProperties} and {@link XCSSAllPseudos}
 * to enable all properties and pseudos.
 *
 * The third generic is used to declare what properties and pseudos should be required.
 *
 * @example
 * ```
 * interface MyComponentProps {
 *   // Color is accepted, all other properties / pseudos are considered violations.
 *   xcss?: XCSSProp<'color', never>;
 *
 *   // Only backgrond color and hover pseudo is accepted.
 *   xcss?: XCSSProp<'backgroundColor', '&:hover'>;
 *
 *   // All properties are accepted, all pseudos are considered violations.
 *   xcss?: XCSSProp<XCSSAllProperties, never>;
 *
 *   // All properties are accepted, only the hover pseudo is accepted.
 *   xcss?: XCSSProp<XCSSAllProperties, '&:hover'>;
 *
 *   // The xcss prop is required as well as the color property. No pseudos are required.
 *   xcss: XCSSProp<XCSSAllProperties, '&:hover', { requiredProperties: 'color' }>;
 * }
 *
 * function MyComponent({ xcss }: MyComponentProps) {
 *   return <div css={{ color: 'var(--ds-text-danger)' }} className={xcss} />
 * }
 * ```
 *
 * The xcss prop works with static inline objects and the [cssMap](https://compiledcssinjs.com/docs/api-cssmap) API.
 *
 * @example
 * ```
 * // Declared as an inline object
 * <Component xcss={{ color: 'var(--ds-text)' }} />
 *
 * // Declared with the cssMap API
 * const styles = cssMap({ text: { color: 'var(--ds-text)' } });
 * <Component xcss={styles.text} />
 * ```
 *
 * To concatenate and conditonally apply styles use the {@link cssMap} {@link cx} functions.
 */
export type XCSSProp<
  TAllowedProperties extends keyof StrictCSSProperties,
  TAllowedPseudos extends CSSPseudos,
  TRequiredProperties extends {
    requiredProperties: TAllowedProperties;
  } = never
> = Internal$XCSSProp<
  TAllowedProperties,
  TAllowedPseudos,
  string,
  object,
  TRequiredProperties,
  'loose'
>;

type Internal$XCSSPropAll<
  TAllowedPseudos extends CSSPseudos,
  TAllowedMediaQueries extends string,
  TSchema,
  TRequiredKey extends keyof StrictCSSProperties,
  TMode extends 'loose' | 'strict',
  TBase extends StrictStyleRecord = SchemaBaseStyle<TSchema>,
  TTop extends StrictStyleRecord = SchemaTopStyle<TSchema, TBase>
> = [XCSSAllPseudos] extends [TAllowedPseudos]
  ? [TRequiredKey] extends [never]
    ? ([TAllowedMediaQueries] extends [never]
        ? SchemaStyleLeaf<TSchema, TBase, TTop>
        : SchemaStyles<TSchema, TAllowedMediaQueries>) &
        BlockedRules<TMode>
    : WithMediaQueries<
        MarkAsRequired<TTop, TRequiredKey> &
          XCSSPseudoSubset<
            XCSSAllProperties,
            TAllowedPseudos,
            TRequiredKey,
            TSchema,
            TBase,
            MarkAsRequired<TBase, TRequiredKey>,
            MarkAsRequired<TTop, TRequiredKey>,
            true
          >,
        TAllowedMediaQueries,
        SchemaStyleLeaf<TSchema, TBase, TTop>
      > &
        BlockedRules<TMode>
  : WithMediaQueries<
      MarkAsRequired<TTop, TRequiredKey> &
        XCSSPseudoSubset<
          XCSSAllProperties,
          TAllowedPseudos,
          TRequiredKey,
          TSchema,
          TBase,
          MarkAsRequired<TBase, TRequiredKey>,
          MarkAsRequired<TTop, TRequiredKey>,
          true
        >,
      TAllowedMediaQueries,
      TTop &
        XCSSPseudoSubset<
          XCSSAllProperties,
          TAllowedPseudos,
          never,
          TSchema,
          TBase,
          TBase,
          TTop,
          true
        >
    > &
      BlockedRules<TMode>;

type Internal$XCSSPropSubset<
  TAllowedProperties extends keyof StrictCSSProperties,
  TAllowedPseudos extends CSSPseudos,
  TAllowedMediaQueries extends string,
  TSchema,
  TRequiredKey extends keyof StrictCSSProperties,
  TMode extends 'loose' | 'strict',
  TBase extends StrictStyleRecord = SchemaBaseStyle<TSchema>,
  TTop extends StrictStyleRecord = SchemaTopStyle<TSchema, TBase>,
  TBaseSubset extends StrictStyleRecord = XCSSSubsetValue<TAllowedProperties, TBase>,
  TTopSubset extends StrictStyleRecord = '' extends keyof TSchema
    ? XCSSSubsetValue<TAllowedProperties, TTop>
    : TBaseSubset
> = WithMediaQueries<
  MarkAsRequired<TTopSubset, TRequiredKey> &
    XCSSPseudoSubset<
      TAllowedProperties,
      TAllowedPseudos,
      TRequiredKey,
      TSchema,
      TBase,
      MarkAsRequired<TBaseSubset, TRequiredKey>,
      MarkAsRequired<TTopSubset, TRequiredKey>,
      false
    >,
  TAllowedMediaQueries,
  TTopSubset &
    XCSSPseudoSubset<
      TAllowedProperties,
      TAllowedPseudos,
      never,
      TSchema,
      TBase,
      TBaseSubset,
      TTopSubset,
      false
    >
> &
  BlockedRules<TMode>;

export type Internal$XCSSProp<
  TAllowedProperties extends keyof StrictCSSProperties,
  TAllowedPseudos extends CSSPseudos,
  TAllowedMediaQueries extends string,
  TSchema,
  TRequiredProperties extends {
    requiredProperties: TAllowedProperties;
  },
  TMode extends 'loose' | 'strict'
> =
  | (IsAllEffectiveProperties<TAllowedProperties, TSchema> extends true
      ? Internal$XCSSPropAll<
          TAllowedPseudos,
          TAllowedMediaQueries,
          TSchema,
          TRequiredProperties['requiredProperties'],
          TMode
        >
      : Internal$XCSSPropSubset<
          TAllowedProperties,
          TAllowedPseudos,
          TAllowedMediaQueries,
          TSchema,
          TRequiredProperties['requiredProperties'],
          TMode
        >)
  | false
  | null
  | undefined;

type CXStyleLeaf = StrictCSSProperties & { readonly [Q in CSSPseudos]?: StrictCSSProperties };

export type CXStyle =
  | (CXStyleLeaf & { readonly [Q in `@media ${string}`]?: CXStyleLeaf } & BlockedRules<'loose'>)
  | false
  | null
  | undefined;

/**
 * ## CX
 *
 * Use in conjunction with the {@link XCSSProp} to concatenate and conditionally apply
 * declared styles. Can only be used with the `cssMap()` and {@link XCSSProp} APIs.
 *
 * @example
 * ```
 * const styles = cssMap({
 *  text: { color: 'var(--ds-text)' },
 *  primary: { color: 'var(--ds-text-brand)' },
 * });
 *
 * <Component xcss={cx(isPrimary && styles.text, !isPrimary && styles.primary)} />
 * ```
 */
export const cx = <TStyles extends [...CXStyle[]]>(...styles: TStyles): TStyles[number] => {
  // At runtime TStyles is resolved down to strings, but not at compile time.
  // We circumvent the type system here because of that.
  const actualStyles = styles as unknown as string[];

  // The output should be a union type of passed in styles. This ensures the call
  // site of xcss prop can raise violations when disallowed styles have been passed.
  return ax(actualStyles) as TStyles[number];
};
