import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { OverlayModule } from '@angular/cdk/overlay';
import { ScrollingModule } from '@angular/cdk/scrolling';
import { ArSelectComponent } from './select.component';
@NgModule({ imports:[CommonModule,OverlayModule,ScrollingModule], declarations:[ArSelectComponent], exports:[ArSelectComponent] })
export class ArSelectModule {}
