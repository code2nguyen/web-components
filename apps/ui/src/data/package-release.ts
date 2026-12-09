import repository from '../../../../package.json'

/** Every published package shares one version, kept in the root package.json (`scripts/release.mjs`). */
export const packageVersion = repository.version
