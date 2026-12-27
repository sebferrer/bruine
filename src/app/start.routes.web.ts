import { Routes } from '@angular/router';
import { HomePage } from './home/home.page';
import { ListenPage } from './listen/listen.page';

/**
 * The first routes of the website: the home page at the root, its secondary pages (updates, privacy, terms),
 * then the app under /listen. Replaces start.routes.ts in the site build.
 * The addresses are also in scripts/build-web.mjs and, for the site's pages, in platform.web.ts.
 */
export const START_ROUTES: Routes = [
  { path: '', component: HomePage },
  { path: 'listen', component: ListenPage, title: 'Bruine' },
  // The secondary pages set the browser tab title themselves (site-page.ts)
  { path: 'updates', loadComponent: () => import('./site/updates.page').then((m) => m.UpdatesPage) },
  { path: 'privacy', loadComponent: () => import('./site/legal.page').then((m) => m.LegalPage), data: { doc: 'privacy' } },
  {
    path: 'terms-conditions',
    loadComponent: () => import('./site/legal.page').then((m) => m.LegalPage),
    data: { doc: 'terms' },
  },
];
