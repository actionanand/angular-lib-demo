import { Component, InjectionToken, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, Routes } from '@angular/router';
import { BackupDataAdapter, BackupRestorePanel, BackupSuiteConfig, ManualBackupMessage, provideBackup } from '@ng-ar/backup-ui';
import { DropboxSyncError, MockDropboxTransport } from '@ng-ar/dropbox-sync/headless';
import { ManualBackupService } from '@ng-ar/manual-backup';

function syntheticDataset() {
  const notes = signal(['Pack the field kit', 'Check tomorrow’s itinerary']);
  let revision = 1;
  const decode = async (file: Blob): Promise<string[]> => {
    const entries: unknown = JSON.parse(await file.text());
    if (!Array.isArray(entries) || !entries.every(entry => typeof entry === 'string')) {
      throw new DropboxSyncError('invalid-backup');
    }
    return entries;
  };
  const adapter: BackupDataAdapter = {
    async snapshot() {
      const serialized = JSON.stringify(notes());
      return { revision: String(revision), fingerprint: serialized, bytes: new Blob([serialized]) };
    },
    async preview(bytes) {
      const incoming = await decode(bytes);
      return { summary: `${incoming.length} synthetic notes`, details: incoming, canReplace: true, canMerge: true };
    },
    async applyRestore(bytes, mode, expected, signal) {
      const incoming = await decode(bytes);
      signal.throwIfAborted();
      if (expected !== String(revision)) throw new DropboxSyncError('local-changed');
      notes.set(mode === 'replace' ? incoming : [...new Set([...notes(), ...incoming])]);
      revision++;
    },
  };
  return { adapter, notes: notes.asReadonly(), add() { notes.update(value => [...value, `Sample note ${++revision}`]); } };
}

const DEMO_DATASET = new InjectionToken<ReturnType<typeof syntheticDataset>>('Synthetic backup notes');

@Component({
  imports: [RouterLink, RouterLinkActive, BackupRestorePanel],
  template: `<main [attr.data-theme]="theme()">
    <nav aria-label="Backup configurations">
      <a routerLink="/backup-restore" routerLinkActive="active" [routerLinkActiveOptions]="{exact:true}">Combined</a>
      <a routerLink="/backup-restore/manual" routerLinkActive="active">Manual only</a>
      <a routerLink="/backup-restore/dropbox" routerLinkActive="active">Dropbox only</a>
      <a routerLink="/backup-restore/encrypted" routerLinkActive="active">Encrypted restores</a>
    </nav>
    <div class="preferences">
      <label>Language <select #lang (change)="language.set(lang.value)"><option value="en">English</option>
        <option value="ta">தமிழ்</option><option value="sa">संस्कृतम्</option></select></label>
      <label>Theme
        <select #themePicker [value]="theme()" (change)="setTheme(themePicker.value)">
          <option value="light">Light</option><option value="dark">Dark</option>
          <option value="system">System</option><option value="host">Host</option>
        </select>
      </label>
      <label><input type="checkbox" (change)="customMessages.set($event.target.checked)" /> Custom restore message</label>
    </div>
    <ng-ar-backup-restore [themeMode]="theme()" [language]="language()"
      [manualTranslations]="customMessages() ? restoreMessages : {}" />
    <section class="dataset" aria-label="Synthetic dataset">
      <h2>Demo notes</h2>
      <p>The Dropbox demo uses synthetic storage.</p>
      <ul>@for (note of dataset.notes(); track $index) { <li>{{ note }}</li> }</ul>
      <button type="button" (click)="dataset.add()">Add demo note</button>
      @if (manual) {
        <button type="button" [disabled]="!!manual.operation()" (click)="prepareHeadless()">Prepare using the headless API</button>
      }
      <p role="status">{{ result() }}</p>
    </section>
  </main>`,
  styles: `
    main { padding:clamp(.65rem,4vw,1.7rem); max-width:58rem; margin:auto; color:#17251e; background:#f5f6f1; font-family:system-ui,sans-serif; }
    main[data-theme="dark"] { color:#edf4ef; background:#101713; color-scheme:dark; }
    @media (prefers-color-scheme: dark) {
      main[data-theme="system"] { color:#edf4ef; background:#101713; color-scheme:dark; }
    }
    main[data-theme="host"] {
      --ng-ar-ds-surface:#f4f0ff;
      --ng-ar-ds-text:#21142d;
      --ng-ar-ds-primary:#503271;
      --ng-ar-ds-primary-hover:#392153;
      --ng-ar-ds-radius:.6rem;
    }
    nav,.preferences { display:flex; flex-wrap:wrap; gap:.7rem; align-items:center; margin-block-end:1rem; }
    a,button { color:inherit; border:1px solid; border-radius:.5rem; padding:.35rem .65rem; margin-inline-end:.4rem; background:transparent; }
    a.active { font-weight:bold; } .dataset { padding-block:1rem; } h2 { font-size:1rem; }`,
})
export class BackupSuiteDemo {
  readonly dataset = inject(DEMO_DATASET);
  readonly manual = inject(ManualBackupService, { optional: true });
  readonly language = signal('en');
  readonly theme = signal<NonNullable<BackupSuiteConfig['theme']>>('light');
  readonly customMessages = signal(false);
  readonly restoreMessages: Partial<Record<ManualBackupMessage, string>> = {
    invalid: 'Choose a supported, authenticated notes backup.',
  };
  readonly result = signal('');

  setTheme(mode: string): void {
    if (mode === 'light' || mode === 'dark' || mode === 'system' || mode === 'host') this.theme.set(mode);
  }

  async prepareHeadless(): Promise<void> {
    const manual = this.manual;
    if (!manual) return;
    try {
      const ready = await manual.prepare();
      this.result.set(`Prepared ${ready.filename} (${ready.size} bytes)`);
      manual.discardPrepared(ready.id);
    } catch {
      this.result.set('Set a manual password in the panel before using the headless command.');
    }
  }
}

function demo(path: string, mode: 'combined' | 'manual' | 'dropbox', requireEncryptedRestore = false): Routes[number] {
  const dataset = syntheticDataset();
  const transport = mode === 'manual' ? undefined : new MockDropboxTransport();
  return { path, component: BackupSuiteDemo, providers: [
    { provide: DEMO_DATASET, useValue: dataset },
    ...provideBackup({ appName: 'Demo notes', adapter: dataset.adapter, prefix: 'notes',
      manual: mode === 'dropbox' ? false : { requireEncryptedRestore },
      dropbox: transport ? {
        namespace: 'notes-demo', directory: '/notes-demo', prefix: 'notes', requireEncryptedRestore,
      } : undefined,
    }, transport),
  ] };
}

export const backupSuiteRoutes: Routes = [demo('manual', 'manual'), demo('dropbox', 'dropbox'), demo('encrypted', 'combined', true), demo('', 'combined')];
