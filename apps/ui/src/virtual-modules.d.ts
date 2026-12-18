/** `plugin/component-loaders.mjs`: independently loadable registration modules for each documented tag. */
declare module 'virtual:component-loaders' {
  export const loaders: Readonly<Record<string, ReadonlyArray<() => Promise<unknown>>>>
}
