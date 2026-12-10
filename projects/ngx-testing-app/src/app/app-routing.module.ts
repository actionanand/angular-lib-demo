import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';

import { PopoverDemoComponent } from './pages/popover-demo/popover-demo.component';
import { HomeComponent } from './pages/home/home.component';

const routes: Routes = [
  {
    path: '',
    component: HomeComponent
  },
  { path: 'popover', component: PopoverDemoComponent }
];

@NgModule({
  imports: [RouterModule.forRoot(routes)],
  exports: [RouterModule]
})
export class AppRoutingModule { }
