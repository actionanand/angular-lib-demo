import { InjectionToken } from '@angular/core';
import { DropboxSyncConfig, DropboxTransport } from './contracts';

/** Keeps the browser transport lazy and allows the browser boundary to be replaced in tests. */
export const BROWSER_TRANSPORT_FACTORY = new InjectionToken<
  (config: DropboxSyncConfig, view: Window) => Promise<DropboxTransport>
>('Dropbox browser transport factory', {
  providedIn: 'root',
  factory: () => async (config, view) => {
    const { BrowserDropboxTransport } = await import('./browser-transport');
    return new BrowserDropboxTransport(config, view);
  },
});
