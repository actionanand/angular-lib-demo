import { Routes } from '@angular/router';
import { provideSvgIcons } from '@ng-ar/svg-icon';

import { HomeComponent } from './home.component';

export const homeRoutes: Routes = [
  { path: '', component: HomeComponent, providers: [provideSvgIcons()] }
];
