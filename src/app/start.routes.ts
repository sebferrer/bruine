import { Routes } from '@angular/router';
import { ListenPage } from './listen/listen.page';

/** The first routes of the app: it opens directly on Listen. The website has its own (start.routes.web.ts). */
export const START_ROUTES: Routes = [{ path: '', component: ListenPage, title: 'Bruine' }];
