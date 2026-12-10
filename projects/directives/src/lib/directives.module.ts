import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ArClickOutsideDirective, ArAutofocusDirective, ArAncestorClassDirective, ArPointerTrackerDirective } from './directives';
import { ArPointerComponent } from './pointer.component';
const declarations = [ArClickOutsideDirective, ArAutofocusDirective, ArAncestorClassDirective, ArPointerTrackerDirective, ArPointerComponent];
@NgModule({ imports: [CommonModule], declarations, exports: declarations })
export class ArDirectivesModule {}
