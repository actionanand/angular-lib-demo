import { Component } from '@angular/core';
import { FormControl } from '@angular/forms';
import { ArPointerPosition } from '@ng-ar/directives';

@Component({selector:'app-dropdown-demo',templateUrl:'./dropdown-demo.html'})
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
@Component({selector:'app-select-demo',templateUrl:'./select-demo.html'})
export class SelectDemoComponent {
  items = Array.from({length:10000}, (_,id) => ({id,label:'Item #' + id}));
  value: unknown = null;
  multiple: unknown = [];
  control = new FormControl<number | null>(3);
}
@Component({selector:'app-toggle-demo',templateUrl:'./toggle-demo.html'})
export class ToggleDemoComponent {
  enabled = false;
  compound = true;
  nested = false;
  custom = false;
  control = new FormControl(true, {nonNullable:true});
}
@Component({selector:'app-directives-demo',templateUrl:'./directives-demo.html'})
export class DirectivesDemoComponent {
  outside = 0;
  show = false;
  ancestor = false;
  position: ArPointerPosition = {x:0,y:0,localX:0,localY:0,pointerType:'mouse'};
}
