import { Routes } from '@angular/router';
import { ListenPage } from './listen/listen.page';

export const routes: Routes = [
  { path: '', component: ListenPage, title: 'Bruine' },
  {
    path: 'atelier',
    loadComponent: () => import('./atelier/atelier.page').then((m) => m.AtelierPage),
    title: 'Atelier',
  },
  // Le volet pédagogique n'est chargé qu'à la première visite
  { path: 'comprendre', loadChildren: () => import('./learn/learn.routes').then((m) => m.LEARN_ROUTES) },
  {
    path: 'reglages',
    loadComponent: () => import('./about/about.page').then((m) => m.AboutPage),
    title: 'Réglages',
  },
  { path: 'a-propos', redirectTo: 'reglages' },
  { path: '**', redirectTo: '' },
];
