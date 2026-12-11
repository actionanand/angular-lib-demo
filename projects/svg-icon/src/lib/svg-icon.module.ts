import { EnvironmentProviders, ModuleWithProviders, NgModule, Provider, makeEnvironmentProviders } from '@angular/core';

import { SVG_ICON_REGISTRY_PROVIDER } from './services/svg-icon-registry/svg-icon-registry.service';
import { SvgIconComponent } from './svg-icon/svg-icon.component';
import { SvgHttpLoader, SvgLoader } from './services/svg-loader/svg-loader';

export interface AngularSvgIconConfig {
  loader?: Provider;
}

function svgIconProviders(config: AngularSvgIconConfig): Provider[] {
  return [
    SVG_ICON_REGISTRY_PROVIDER,
    config.loader || { provide: SvgLoader, useClass: SvgHttpLoader }
  ];
}

export function provideSvgIcons(config: AngularSvgIconConfig = {}): EnvironmentProviders {
  return makeEnvironmentProviders(svgIconProviders(config));
}

@NgModule({
  imports: [SvgIconComponent],
  exports: [SvgIconComponent]
})
export class SvgIconModule {
  static forRoot(config: AngularSvgIconConfig = {}): ModuleWithProviders<SvgIconModule> {
    return { ngModule: SvgIconModule, providers: svgIconProviders(config) };
  }
}
