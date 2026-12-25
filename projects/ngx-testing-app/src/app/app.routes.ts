import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', loadChildren: () => import('./pages/home/home.routes').then(m => m.homeRoutes) },
  { path: 'popover', loadComponent: () => import('./pages/popover-demo/popover-demo.component').then(m => m.PopoverDemoComponent) },
  { path: 'dropdown', loadComponent: () => import('./pages/library-demos/dropdown-demo.component').then(m => m.DropdownDemoComponent) },
  { path: 'select', loadComponent: () => import('./pages/library-demos/select-demo.component').then(m => m.SelectDemoComponent) },
  { path: 'toggle', loadComponent: () => import('./pages/library-demos/toggle-demo.component').then(m => m.ToggleDemoComponent) },
  { path: 'directives', loadComponent: () => import('./pages/library-demos/directives-demo.component').then(m => m.DirectivesDemoComponent) },
  { path: 'dropbox-sync', loadComponent: () => import('./pages/library-demos/dropbox-sync-demo.component').then(m => m.DropboxSyncDemoComponent) },
  { path: 'backup-restore', loadChildren: () => import('./pages/library-demos/backup-suite-demo').then(m => m.backupSuiteRoutes) },
];
