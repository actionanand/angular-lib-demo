import { NgModule } from '@angular/core';
import { ArClickOutsideDirective, ArAutofocusDirective, ArAncestorClassDirective, ArPointerTrackerDirective } from './directives';
import { ArPointerComponent } from './pointer.component';
const declarations = [ArClickOutsideDirective, ArAutofocusDirective, ArAncestorClassDirective, ArPointerTrackerDirective, ArPointerComponent];
@NgModule({ imports: declarations, exports: declarations })
export class ArDirectivesModule {}
