import { Routes } from '@angular/router';
import { ListenPage } from './listen/listen.page';

/** Les premières routes de l'appli : elle s'ouvre directement sur Écouter. Le site web a les siennes (start.routes.web.ts). */
export const START_ROUTES: Routes = [{ path: '', component: ListenPage, title: 'Bruine' }];
