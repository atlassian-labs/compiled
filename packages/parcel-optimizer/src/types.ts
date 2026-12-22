export interface ParcelOptimizerOpts {
  /**
   * Indicates whether CSS content is inlined in HTML or served as a external .css file.
   * Defaults to `false`.
   */
  inlineCss: boolean;

  /**
   * Whether to sort at-rules, including media queries.
   * Defaults to `true`.
   */
  sortAtRules: boolean;

  /**
   * Whether to sort shorthand and longhand properties,
   * eg. `margin` before `margin-top` for enforced determinism.
   * Defaults to `true`.
   */
  sortShorthand?: boolean;

  /**
   * Whether to cache the style rules of each child bundle for the life of the worker.
   * HTML bundles in one build walk nearly the same child bundles, so large builds spend less time collecting rules.
   * Only applies to one-shot builds: it is ignored when HMR or the dev server is on,
   * as a rebuild can change a bundle's assets while keeping the same bundle object.
   * Do not enable it for watch builds that run without HMR.
   * Defaults to `false`.
   */
  cacheBundleRules?: boolean;

  /**
   * Prefix for the name of the extracted stylesheet, which is `<prefix>.<content hash>.css`.
   * With a fixed prefix, HTML bundles that produce the same stylesheet share one file.
   * Only applies when `inlineCss` is `false`.
   * Defaults to the name of the HTML bundle.
   */
  cssFileNamePrefix?: string;
}
