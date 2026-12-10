import { NgModule } from '@angular/core';
import { BrowserAnimationsModule } from '@angular/platform-browser/animations';
import { ArPopoverModule } from '@ng-ar/popover';
import { PopoverDemoComponent } from './pages/popover-demo/popover-demo.component';
import { BrowserModule } from '@angular/platform-browser';
import { HttpClientModule } from '@angular/common/http';

import { MdInputModule } from '@ng-ar/md-input';
import { SvgIconModule } from '@ng-ar/svg-icon';
import { InputModule } from '@ng-ar/input';
import { BgSvgModule } from '@ng-ar/bg-svg';

import { AppRoutingModule } from './app-routing.module';
import { AppComponent } from './app.component';
import { HomeComponent } from './pages/home/home.component';

@NgModule({
  declarations: [
    AppComponent,
    HomeComponent,
    PopoverDemoComponent
  ],
  imports: [
    BrowserModule,
    BrowserAnimationsModule,
    ArPopoverModule,
    HttpClientModule,
    AppRoutingModule,
    MdInputModule,
    SvgIconModule.forRoot(),
    InputModule,
    BgSvgModule
  ],
  providers: [],
  bootstrap: [AppComponent]
})
export class AppModule { }
