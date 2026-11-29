import { Routes } from '@angular/router';
import { ListenPage } from './listen/listen.page';

export const routes: Routes = [
  { path: '', component: ListenPage, title: 'Bruine' },
  {
    path: 'atelier',
    loadComponent: () => import('./atelier/atelier.page').then((m) => m.AtelierPage),
    title: 'Bruine',
  },
  {
    path: 'reglages',
    loadComponent: () => import('./about/about.page').then((m) => m.AboutPage),
    title: 'Bruine',
  },
  { path: 'a-propos', redirectTo: 'reglages' },
  { path: '**', redirectTo: '' },
];
