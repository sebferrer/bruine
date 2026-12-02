import { Routes } from '@angular/router';
import { HomePage } from './home/home.page';
import { ListenPage } from './listen/listen.page';

/**
 * Les premières routes du site web : la page d'accueil à la racine, ses pages annexes (mises à jour,
 * confidentialité, conditions), puis l'appli sous /listen. Remplace start.routes.ts dans le build du site.
 * Les adresses sont aussi dans scripts/build-web.mjs et, pour les pages du site, dans platform.web.ts.
 */
export const START_ROUTES: Routes = [
  { path: '', component: HomePage },
  { path: 'listen', component: ListenPage, title: 'Bruine' },
  // Les pages annexes posent elles-mêmes le titre de l'onglet (site-page.ts)
  { path: 'updates', loadComponent: () => import('./site/updates.page').then((m) => m.UpdatesPage) },
  { path: 'privacy', loadComponent: () => import('./site/legal.page').then((m) => m.LegalPage), data: { doc: 'privacy' } },
  {
    path: 'terms-conditions',
    loadComponent: () => import('./site/legal.page').then((m) => m.LegalPage),
    data: { doc: 'terms' },
  },
];
