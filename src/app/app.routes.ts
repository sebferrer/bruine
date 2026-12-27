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
    // A sound received through a link (https://bruine.app/shared#...)
    path: 'shared',
    loadComponent: () => import('./shared/shared.page').then((m) => m.SharedPage),
    title: 'Bruine',
  },
  {
    path: 'settings',
    loadComponent: () => import('./about/about.page').then((m) => m.AboutPage),
    title: 'Bruine',
  },
  { path: '**', redirectTo: '' },
];
