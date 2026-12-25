import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { DropboxSyncPanel } from './settings-panel';
import { provideDropboxSync } from '@ng-ar/dropbox-sync/headless';
import { MockDropboxTransport } from '@ng-ar/dropbox-sync/headless';

it('updates language and host theme reactively with and without an explicit theme override', async () => {
  const hostTheme = signal<'light' | 'dark'>('dark');
  TestBed.configureTestingModule({ providers: provideDropboxSync({
    appName: 'Theme test', namespace: 'test', directory: '/test', prefix: 'test', hostTheme,
    adapter: {
      async snapshot() { return { revision: '1', fingerprint: '1', bytes: new Blob(['sample']) }; },
      async preview() { return { summary: 'Sample' }; },
      async applyRestore() { return; },
    },
  }, new MockDropboxTransport()) });
  const fixture = TestBed.createComponent(DropboxSyncPanel);
  await fixture.whenStable();
  const host: HTMLElement = fixture.nativeElement;
  expect(host.dataset['dsTheme']).toBe('dark');
  fixture.componentRef.setInput('language', 'ta-IN');
  hostTheme.set('light');
  await fixture.whenStable();
  expect(host.lang).toBe('ta');
  expect(host.dataset['dsTheme']).toBe('light');
  expect(host.querySelector('h2')?.textContent).toContain('காப்புப்பிரதி');
  fixture.componentRef.setInput('themeMode', 'dark');
  fixture.componentRef.setInput('language', 'fr');
  fixture.componentRef.setInput('fallbackLanguage', 'sa');
  await fixture.whenStable();
  expect(host.dataset['dsTheme']).toBe('dark');
  expect(host.lang).toBe('sa');
});
