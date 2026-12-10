import { firstValueFrom, of } from 'rxjs';

import { SvgLoader } from '../svg-loader/svg-loader';
import { SvgIconRegistryService } from './svg-icon-registry.service';

describe('SvgIconRegistryService', () => {
  const svg = '<svg viewBox="0 0 5 5" xmlns="http://www.w3.org/2000/svg"><path d="M2 1 h1 v1 h1 v1 h-1 v1 h-1 v-1 h-1 v-1 h1 z" /></svg>';
  const url = 'https://example.test/icon.svg';
  let loader: jasmine.SpyObj<SvgLoader>;
  let service: SvgIconRegistryService;

  beforeEach(() => {
    loader = jasmine.createSpyObj<SvgLoader>('SvgLoader', ['getSvg']);
    loader.getSvg.and.returnValue(of(svg));
    service = new SvgIconRegistryService(loader, 'browser', undefined, document);
  });

  it('should add an SVG that does not exist', async () => {
    service.addSvg('icon', svg);
    const icon = await firstValueFrom(service.getSvgByName('icon')!);
    expect(icon?.getAttribute('viewBox')).toBe('0 0 5 5');
  });

  it('should load an SVG by URL', async () => {
    const icon = await firstValueFrom(service.loadSvg(url)!);
    expect(icon?.querySelector('path')).not.toBeNull();
    expect(loader.getSvg).toHaveBeenCalledWith(url);
  });

  it('should load an SVG only once', async () => {
    const icon = await firstValueFrom(service.loadSvg(url)!);
    expect(await firstValueFrom(service.loadSvg(url)!)).toBe(icon);
    expect(loader.getSvg).toHaveBeenCalledTimes(1);
  });

  it('should load an SVG by URL and assign a name', async () => {
    const icon = await firstValueFrom(service.loadSvg(url, 'sample')!);
    expect(await firstValueFrom(service.getSvgByName('sample')!)).toBe(icon);
  });

  it('should remove an SVG', async () => {
    service.addSvg('icon', svg);
    service.unloadSvg('icon');
    await expectAsync(firstValueFrom(service.getSvgByName('icon')!))
      .toBeRejectedWith("No svg with name 'icon' has been loaded");
  });
});
