import { Routes } from '@angular/router';
import { HomePage } from './home/home.page';
import { ListenPage } from './listen/listen.page';

/**
 * Les premières routes du site web : la page d'accueil à la racine, puis l'appli sous /listen.
 * Remplace start.routes.ts dans le build du site. Les adresses sont aussi dans scripts/build-web.mjs.
 */
export const START_ROUTES: Routes = [
  { path: '', component: HomePage },
  { path: 'listen', component: ListenPage, title: 'Bruine' },
];
