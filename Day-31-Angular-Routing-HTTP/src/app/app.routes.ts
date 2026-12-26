import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: 'home', loadComponent: () => import('./student-api.component').then(m => m.StudentApiComponent) },
  { path: 'students', loadComponent: () => import('./student-api.component').then(m => m.StudentApiComponent) },
  { path: 'students/:id', loadComponent: () => import('./student-api.component').then(m => m.StudentApiComponent) },
  { path: 'add-student', loadComponent: () => import('./student-api.component').then(m => m.StudentApiComponent) },
  { path: '', redirectTo: 'home', pathMatch: 'full' }
];
