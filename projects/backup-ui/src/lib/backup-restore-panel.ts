import { Component, InjectionToken, Provider, computed, inject, input } from '@angular/core';
import { BackupDataAdapter, DropboxSyncError, INITIAL_BACKUP_HOST_ACCESS, SyncTheme } from '@ng-ar/backup-core';
import { DropboxSyncConfig, DropboxSyncPanel, DropboxSyncService, DropboxTransport, SyncLanguage, SyncMessage,
  provideDropboxSync } from '@ng-ar/dropbox-sync';
import { ManualBackupConfig, ManualBackupService, provideManualBackup } from '@ng-ar/manual-backup';
import { ManualBackupPanel } from './manual-backup-panel';
import { ManualBackupMessage } from './manual-messages';

const BACKUP_THEME = new InjectionToken<SyncTheme>('Manual backup suite theme');

export interface BackupSuiteConfig {
  readonly appName: string;
  readonly adapter: BackupDataAdapter;
  readonly namespace?: string;
  readonly prefix?: string;
  readonly extension?: string;
  readonly theme?: SyncTheme;
  readonly initialHostAccess?: boolean;
  readonly manual?: false | Omit<ManualBackupConfig, 'appName' | 'adapter' | 'namespace'> & {
    readonly namespace?: string;
    readonly theme?: SyncTheme;
  };
  readonly dropbox?: Omit<DropboxSyncConfig, 'appName' | 'adapter' | 'namespace' | 'prefix'> &
    Partial<Pick<DropboxSyncConfig, 'namespace' | 'prefix'>>;
}

/** The authorization boundary for the engines in this provider scope. */
export class BackupSuiteAccess {
  private readonly manual = inject(ManualBackupService, { optional: true });
  private readonly dropbox = inject(DropboxSyncService, { optional: true });

  setHostAccess(allowed: boolean): void {
    this.manual?.setHostAccess(allowed);
    this.dropbox?.setHostAccess(allowed);
  }
}

export function provideBackup(config: BackupSuiteConfig, cloudTransport?: DropboxTransport): Provider[] {
  const cloud = config.dropbox;
  const manual = config.manual;
  const namespace = config.namespace ?? cloud?.namespace ?? 'backup';
  const prefix = config.prefix ?? cloud?.prefix ?? 'Backup';
  const extension = config.extension ?? cloud?.extension;
  const cloudNamespace = cloud?.namespace ?? namespace;
  if (cloud && !/^[A-Za-z0-9_-]{1,64}$/.test(cloudNamespace)) throw new DropboxSyncError('configuration');
  return [
    { provide: INITIAL_BACKUP_HOST_ACCESS, useValue: config.initialHostAccess ?? true },
    { provide: BackupSuiteAccess, useFactory: () => new BackupSuiteAccess() },
    { provide: BACKUP_THEME, useValue: (manual === false ? undefined : manual?.theme) ?? config.theme ?? 'host' },
    ...(cloud ? provideDropboxSync({ ...cloud, appName: config.appName, adapter: config.adapter,
      namespace: cloudNamespace, prefix: cloud.prefix ?? prefix, extension: (cloud.extension ?? extension)?.replace(/^\./, ''),
      theme: cloud.theme ?? config.theme }, cloudTransport) : []),
    ...(manual === false ? [] : provideManualBackup(() => {
      const cloudService = inject(DropboxSyncService, { optional: true });
      return { ...manual, appName: config.appName, adapter: config.adapter,
        namespace: manual?.namespace ?? namespace,
        prefix: manual?.prefix ?? prefix, extension: manual?.extension ?? extension,
        datasetBusy: () => !!cloudService?.activeOperation()?.active || manual?.datasetBusy?.() === true };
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
          [themeMode]="themeMode() ?? cloud.config.theme ?? 'host'" [translations]="dropboxTranslations()" />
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
