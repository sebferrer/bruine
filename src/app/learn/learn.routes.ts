import { Routes } from '@angular/router';
import { LearnIndexPage } from './learn-index.page';
import { LessonPage } from './lesson.page';

export const LEARN_ROUTES: Routes = [
  { path: '', component: LearnIndexPage, title: 'La couleur des bruits' },
  { path: ':slug', component: LessonPage, title: 'La couleur des bruits' },
];
