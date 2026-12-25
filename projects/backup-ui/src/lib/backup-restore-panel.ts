import { Component, InjectionToken, Provider, computed, inject, input } from '@angular/core';
import { BackupDataAdapter, SyncTheme } from '@ng-ar/backup-core';
import { DropboxSyncConfig, DropboxSyncPanel, DropboxSyncService, DropboxTransport, SyncLanguage, SyncMessage,
  provideDropboxSync } from '@ng-ar/dropbox-sync';
import { ManualBackupConfig, ManualBackupService, provideManualBackup } from '@ng-ar/manual-backup';
import { ManualBackupPanel } from './manual-backup-panel';
import { ManualBackupMessage } from './manual-messages';

const BACKUP_THEME = new InjectionToken<SyncTheme>('Backup suite theme');

export interface BackupSuiteConfig {
  readonly appName: string;
  readonly adapter: BackupDataAdapter;
  readonly namespace?: string;
  readonly prefix?: string;
  readonly extension?: string;
  readonly theme?: SyncTheme;
  readonly manual?: false | Omit<ManualBackupConfig, 'appName' | 'adapter' | 'namespace'> & { readonly namespace?: string };
  readonly dropbox?: Omit<DropboxSyncConfig, 'appName' | 'adapter'>;
}

export function provideBackup(config: BackupSuiteConfig, cloudTransport?: DropboxTransport): Provider[] {
  const cloud = config.dropbox;
  const manual = config.manual;
  return [
    { provide: BACKUP_THEME, useValue: config.theme ?? 'host' },
    ...(cloud ? provideDropboxSync({ ...cloud, appName: config.appName, adapter: config.adapter,
      theme: cloud.theme ?? config.theme }, cloudTransport) : []),
    ...(manual === false ? [] : provideManualBackup(() => {
      const cloudService = inject(DropboxSyncService, { optional: true });
      return { ...manual, appName: config.appName, adapter: config.adapter,
        namespace: manual?.namespace ?? config.namespace ?? cloud?.namespace ?? 'backup',
        prefix: manual?.prefix ?? config.prefix, extension: manual?.extension ?? config.extension,
        datasetBusy: () => !!cloudService?.busy() || manual?.datasetBusy?.() === true };
    })),
  ];
}

@Component({
  selector: 'ng-ar-backup-restore',
  imports: [ManualBackupPanel, DropboxSyncPanel],
  template: `
    <section [attr.aria-label]="heading()">
      <h1>{{ heading() }}</h1>
      @if (manual) {
        <ng-ar-manual-backup [language]="language()" [fallbackLanguage]="fallbackLanguage()"
          [themeMode]="effectiveTheme()" [translations]="manualTranslations()" />
      }
      @if (cloud) {
        <ng-ar-dropbox-sync [language]="language()" [fallbackLanguage]="fallbackLanguage()"
          [themeMode]="effectiveTheme()" [translations]="dropboxTranslations()" />
      }
    </section>`,
  styles: `
    :host { display:block; color:var(--ng-ar-ds-text,inherit); }
    section { max-width:56rem; margin-inline:auto; display:grid; gap:var(--ng-ar-ds-space,.9rem); min-width:0; }
    h1 { margin:0; font-size:clamp(1.35rem,3.3vw,1.9rem); line-height:1.18; overflow-wrap:anywhere; }`,
})
export class BackupRestorePanel {
  readonly manual = inject(ManualBackupService, { optional: true });
  readonly cloud = inject(DropboxSyncService, { optional: true });
  readonly language = input<string>('en');
  readonly fallbackLanguage = input<SyncLanguage>('en');
  readonly themeMode = input<SyncTheme>();
  private readonly providerTheme = inject(BACKUP_THEME, { optional: true });
  readonly effectiveTheme = computed(() => this.themeMode() ?? this.providerTheme ?? 'host');
  readonly manualTranslations = input<Partial<Record<ManualBackupMessage, string>>>({});
  readonly dropboxTranslations = input<Partial<Record<SyncMessage, string>>>({});
  readonly heading = computed(() => {
    const names = { en: 'Backup & Restore', ta: 'காப்புப்பிரதி மற்றும் மீட்டமைப்பு', sa: 'सञ्चयः पुनर्स्थापनं च' };
    const language = this.language().toLowerCase().split('-')[0];
    return language === 'en' || language === 'ta' || language === 'sa' ? names[language] : names[this.fallbackLanguage()];
  });
}
