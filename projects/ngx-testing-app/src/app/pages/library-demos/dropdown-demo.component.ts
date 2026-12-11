import { Component } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ArDropdownComponent } from '@ng-ar/dropdown';

@Component({
    selector: 'app-dropdown-demo', templateUrl: './dropdown-demo.html',
    standalone: true,
    imports: [ArDropdownComponent, ReactiveFormsModule]
})
export class DropdownDemoComponent {
  languages = ['Tamil','English','Sanskrit'];
  language: string | null = null;
  sharks = [{name:'Great White',latin:'Carcharodon carcharias',status:'Vulnerable'},{name:'Great hammerhead',latin:'Sphyrna mokarran',status:'Endangered'},{name:'Angular roughshark',latin:'Oxynotus centrina',status:'Vulnerable'},{name:'Pyjama',latin:'Poroderma africanum',status:'Near Threatened'}];
  tractors = [{name:'New Holland T7',stars:3,img:'assets/images/tractor-blue.svg'},{name:'Doe Dual Drive',stars:5,img:'assets/images/tractor-green.svg'},{name:'Massey Ferguson',stars:1,img:'assets/images/tractor-red.svg'}];
  shark: typeof this.sharks[number] | null = null;
  tractor: typeof this.tractors[number] | null = null;
  purchase = '';
  control = new FormControl<string | null>(null);
  unavailable = (language: string): boolean => language === 'Sanskrit';
}
