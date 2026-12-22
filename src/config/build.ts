declare const __BUILD_ID__: string;
declare const __ASSETS_ID__: string;

/** Commit this build came from, or 'dev'. */
export const BUILD_ID = typeof __BUILD_ID__ === 'string' ? __BUILD_ID__ : 'dev';

const ASSETS_ID = typeof __ASSETS_ID__ === 'string' ? __ASSETS_ID__ : '';

/** The tag changes when any art, font or song changes, so a new build never runs with old files from the cache. */
export function assetUrl(path: string): string {
  return ASSETS_ID ? `${path}?v=${ASSETS_ID}` : path;
}
