import { ArDropdownModule } from '@ng-ar/dropdown';
import { ArSelectModule } from '@ng-ar/select';
import { ArToggleModule } from '@ng-ar/toggle';
import { ArDirectivesModule } from '@ng-ar/directives';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { DropdownDemoComponent, SelectDemoComponent, ToggleDemoComponent, DirectivesDemoComponent } from './pages/library-demos/library-demos';
import { DemoPopoverContentComponent } from './pages/popover-demo/popover-demo.component';
import { NgModule } from '@angular/core';
import { BrowserAnimationsModule } from '@angular/platform-browser/animations';
import { ArPopoverModule } from '@ng-ar/popover';
import { PopoverDemoComponent } from './pages/popover-demo/popover-demo.component';
import { BrowserModule } from '@angular/platform-browser';
import { provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';

import { MdInputModule } from '@ng-ar/md-input';
import { SvgIconModule } from '@ng-ar/svg-icon';
import { InputModule } from '@ng-ar/input';
import { BgSvgModule } from '@ng-ar/bg-svg';

import { AppRoutingModule } from './app-routing.module';
import { AppComponent } from './app.component';
import { HomeComponent } from './pages/home/home.component';

@NgModule({ declarations: [
        AppComponent,
        HomeComponent,
        PopoverDemoComponent,
        DemoPopoverContentComponent,
        DropdownDemoComponent,
        SelectDemoComponent,
        ToggleDemoComponent,
        DirectivesDemoComponent
    ],
    bootstrap: [AppComponent], imports: [BrowserModule,
        BrowserAnimationsModule,
        ArPopoverModule,
        FormsModule,
        ReactiveFormsModule,
        ArDropdownModule,
        ArSelectModule,
        ArToggleModule,
        ArDirectivesModule,
        AppRoutingModule,
        MdInputModule,
        SvgIconModule.forRoot(),
        InputModule,
        BgSvgModule], providers: [provideHttpClient(withInterceptorsFromDi())] })
export class AppModule { }
