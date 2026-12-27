/** The website: replaces platform.ts in the site build (see that file). */

/** Website build: home page at the root, the app under /listen. */
export const WEB_SITE = true;

/** Address of the Listen screen. On the site, the root is the home page. */
export const LISTEN_URL = '/listen';

/**
 * Pages with their own layout, without the app's menu or playback bar: the home page, the updates and the
 * legal pages (start.routes.web.ts).
 */
export const SITE_PAGES: readonly string[] = ['/', '/updates', '/privacy', '/terms-conditions'];
