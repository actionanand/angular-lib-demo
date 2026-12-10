import { DropdownDemoComponent, SelectDemoComponent, ToggleDemoComponent, DirectivesDemoComponent } from './pages/library-demos/library-demos';
import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';

import { PopoverDemoComponent } from './pages/popover-demo/popover-demo.component';
import { HomeComponent } from './pages/home/home.component';

const routes: Routes = [
  {
    path: '',
    component: HomeComponent
  },
  { path: 'popover', component: PopoverDemoComponent },
  { path: 'dropdown', component: DropdownDemoComponent },
  { path: 'select', component: SelectDemoComponent },
  { path: 'toggle', component: ToggleDemoComponent },
  { path: 'directives', component: DirectivesDemoComponent }
];

@NgModule({
  imports: [RouterModule.forRoot(routes)],
  exports: [RouterModule]
})
export class AppRoutingModule { }
