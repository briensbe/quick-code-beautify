import { Routes } from '@angular/router';
import { CodeBeautifierComponent } from './pages/code-beautifier/code-beautifier.component';
import { MarkdownCleanerComponent } from './pages/markdown-cleaner/markdown-cleaner.component';

export const routes: Routes = [
  {
    path: '',
    redirectTo: 'beautifier',
    pathMatch: 'full',
  },
  {
    path: 'beautifier',
    component: CodeBeautifierComponent,
    title: 'Quick Beautifier — JSON, XML & HTML',
  },
  {
    path: 'markdown-cleaner',
    component: MarkdownCleanerComponent,
    title: 'Markdown Cleaner — Antigravity Traces',
  },
  {
    path: '**',
    redirectTo: 'beautifier',
  },
];
