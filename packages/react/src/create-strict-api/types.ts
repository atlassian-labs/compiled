import type {
  StrictCSSProperties,
  CSSPseudoElements,
  CSSPseudos,
  AllCSSPseudoClasses,
} from '../types.js';

/**
 * This is the shape of the generic object that `createStrictAPI()` takes.
 * It's deliberately a subset of `AllowedStyles` and does not take at rules
 * and pseudo elements.
 */
export type CompiledSchemaShape = StrictCSSProperties & {
  [Q in AllCSSPseudoClasses]?: StrictCSSProperties;
};

export type PseudosDeclarations = { [Q in CSSPseudos]?: StrictCSSProperties };

export type MediaQueries<TMediaQuery extends string> = {
  [Q in `@media ${TMediaQuery}`]?: StrictCSSProperties & PseudosDeclarations;
};

export type AllowedStyles<TMediaQuery extends string> = StrictCSSProperties &
  PseudosDeclarations &
  MediaQueries<TMediaQuery>;

export type ApplySchemaValue<
  TSchema,
  TKey extends keyof StrictCSSProperties,
  TPseudoKey extends AllCSSPseudoClasses | ''
> = TKey extends keyof TSchema
  ? // TKey is a valid property on the schema
    TPseudoKey extends keyof TSchema
    ? TKey extends keyof TSchema[TPseudoKey]
      ? // We found a more specific value under TPseudoKey.
        TSchema[TPseudoKey][TKey]
      : // Did not found anything specific, use the top level TSchema value.
        TSchema[TKey]
    : // Did not found anything specific, use the top level TSchema value.
      TSchema[TKey]
  : // TKey wasn't found on the schema, fallback to the CSS property value
    StrictCSSProperties[TKey];

/**
 * Recursively maps over object properties to resolve them to either a {@link TSchema}
 * value if present, else fallback to its value from {@link StrictCSSProperties}. If
 * the property isn't a known property its value will be resolved to `never`.
 */
export type ApplySchema<TObject, TSchema, TPseudoKey extends AllCSSPseudoClasses | '' = ''> = {
  [TKey in keyof TObject]?: TKey extends keyof StrictCSSProperties
    ? // TKey is a valid CSS property, try to resolve its value.
      ApplySchemaValue<TSchema, TKey, TPseudoKey>
    : TKey extends AllCSSPseudoClasses
    ? // TKey is a valid pseudo class, recursively resolve its child properties
      // while passing down the parent pseudo key to resolve any specific schema types.
      ApplySchema<TObject[TKey], TSchema, TKey>
    : TKey extends `@${string}` | CSSPseudoElements
    ? // TKey is either an at rule or a pseudo element, either way we don't care about
      // passing down the key so we recursively resolve its child properties starting at
      // the base schema, treating it as if it's not inside an object.
      ApplySchema<TObject[TKey], TSchema>
    : // Fallback case, did not find a valid CSS property, at rule, or pseudo.
      // Resolve the value to `never` which will end up being a type violation.
      never;
};

export type ApplySchemaMap<TStylesMap, TSchema> = {
  [P in keyof TStylesMap]: ApplySchema<TStylesMap[P], TSchema>;
};

export type StrictStyleRecord = { readonly [K in keyof StrictCSSProperties]?: unknown };

/**
 * Resolves base CSS property values against {@link TSchema} once so they can be
 * shared across all non-overridden pseudo selectors and media queries.
 */
export type SchemaBaseStyle<TSchema> = [keyof TSchema] extends [never]
  ? StrictCSSProperties
  : {
      [Q in keyof StrictCSSProperties]: Q extends keyof TSchema
        ? TSchema[Q]
        : StrictCSSProperties[Q];
    };

/**
 * Applies a single pseudo (or explicit `''`) override from {@link TSchema} on top
 * of the hoisted {@link TBase} style. Only instantiated for keys present on {@link TSchema}.
 */
export type SchemaPseudoStyle<
  TSchema,
  Q extends keyof TSchema,
  TBase extends StrictStyleRecord = SchemaBaseStyle<TSchema>
> = {
  [K in keyof StrictCSSProperties]: K extends keyof NonNullable<TSchema[Q]>
    ? NonNullable<TSchema[Q]>[K]
    : TBase[K];
};

export type SchemaTopStyle<
  TSchema,
  TBase extends StrictStyleRecord = SchemaBaseStyle<TSchema>
> = '' extends keyof TSchema ? SchemaPseudoStyle<TSchema, '' & keyof TSchema, TBase> : TBase;

export type SchemaPseudos<
  TSchema,
  TBase extends StrictStyleRecord = SchemaBaseStyle<TSchema>,
  TTop extends StrictStyleRecord = SchemaTopStyle<TSchema, TBase>
> = [Extract<AllCSSPseudoClasses | '', keyof TSchema>] extends [never]
  ? { [Q in CSSPseudos]?: TBase }
  : {
      [Q in CSSPseudos]?: Q extends AllCSSPseudoClasses & keyof TSchema
        ? SchemaPseudoStyle<TSchema, Q, TBase>
        : Q extends CSSPseudoElements
        ? TTop
        : TBase;
    };

export type SchemaStyleLeaf<
  TSchema,
  TBase extends StrictStyleRecord = SchemaBaseStyle<TSchema>,
  TTop extends StrictStyleRecord = SchemaTopStyle<TSchema, TBase>
> = TTop & SchemaPseudos<TSchema, TBase, TTop>;

export type SchemaMediaQueries<TAllowedMediaQueries extends string, TLeaf> = {
  [Q in `@media ${TAllowedMediaQueries}`]?: TLeaf;
};

export type SchemaStyles<
  TSchema,
  TAllowedMediaQueries extends string = never
> = SchemaStyleLeaf<TSchema> & SchemaMediaQueries<TAllowedMediaQueries, SchemaStyleLeaf<TSchema>>;
