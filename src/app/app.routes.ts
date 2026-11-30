import { Routes } from '@angular/router';
import { START_ROUTES } from './start.routes';

export const routes: Routes = [
  ...START_ROUTES,
  {
    path: 'studio',
    loadComponent: () => import('./atelier/atelier.page').then((m) => m.AtelierPage),
    title: 'Bruine',
  },
  {
    path: 'settings',
    loadComponent: () => import('./about/about.page').then((m) => m.AboutPage),
    title: 'Bruine',
  },
  { path: '**', redirectTo: '' },
];
