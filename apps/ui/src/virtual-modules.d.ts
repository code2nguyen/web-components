/** `plugin/component-loaders.mjs`: one loader per side-effect import of `src/data/component-modules.ts`. */
declare module 'virtual:component-loaders' {
  export const loaders: ReadonlyArray<() => Promise<unknown>>
}
