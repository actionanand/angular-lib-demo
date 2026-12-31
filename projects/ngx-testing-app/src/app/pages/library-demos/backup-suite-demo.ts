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
    <nav class="backup-modes" aria-label="Backup configurations">
      <a routerLink="/backup-restore" routerLinkActive="active" ariaCurrentWhenActive="page" [routerLinkActiveOptions]="{exact:true}">Combined</a>
      <a routerLink="/backup-restore/manual" routerLinkActive="active" ariaCurrentWhenActive="page">Manual only</a>
      <a routerLink="/backup-restore/dropbox" routerLinkActive="active" ariaCurrentWhenActive="page">Dropbox only</a>
      <a routerLink="/backup-restore/encrypted" routerLinkActive="active" ariaCurrentWhenActive="page">Encrypted restores</a>
    </nav>
    <div class="preferences">
      <label class="preference-field">Language
        <span class="select-wrap"><select #lang [value]="language()" (change)="language.set(lang.value)">
          <option value="en">English</option><option value="ta">தமிழ்</option><option value="sa">संस्कृतम्</option>
        </select></span>
      </label>
      <label class="preference-field">Theme
        <span class="select-wrap"><select #themePicker [value]="theme()" (change)="setTheme(themePicker.value)">
          <option value="light">Light</option><option value="dark">Dark</option>
          <option value="system">System</option><option value="host">Host</option>
        </select></span>
      </label>
      <label class="checkbox-field"><input type="checkbox" [checked]="customMessages()" (change)="customMessages.set($event.target.checked)" /> Custom restore message</label>
    </div>
    <ng-ar-backup-restore [themeMode]="theme()" [language]="language()"
      [manualTranslations]="customMessages() ? restoreMessages : {}" />
    <section class="dataset" aria-label="Synthetic dataset">
      <h2>Demo notes</h2>
      <p>The Dropbox demo uses synthetic storage.</p>
      <ul>@for (note of dataset.notes(); track $index) { <li>{{ note }}</li> }</ul>
      <div class="dataset-actions">
        <button class="secondary-action" type="button" (click)="dataset.add()">Add demo note</button>
        @if (manual) {
          <button class="primary-action" type="button" [disabled]="!!manual.operation()" (click)="prepareHeadless()">Prepare using the headless API</button>
        }
      </div>
      <p role="status">{{ result() }}</p>
    </section>
  </main>`,
  styles: `
    main {
      --demo-bg: #f5f6f1;
      --demo-surface: #fff;
      --demo-text: #17251e;
      --demo-border: #79968a;
      --demo-primary: #185a43;
      --demo-on-primary: #fff;
      box-sizing: border-box;
      max-width: 62rem;
      margin: auto;
      padding: clamp(.75rem, 4vw, 1.7rem);
      color: var(--demo-text);
      background: var(--demo-bg);
      font-family: system-ui, sans-serif;
      color-scheme: light;
    }
    main[data-theme="dark"] {
      --demo-bg: #101713;
      --demo-surface: #1c2922;
      --demo-text: #edf4ef;
      --demo-border: #789688;
      --demo-primary: #a1dfbd;
      --demo-on-primary: #122c20;
      color-scheme: dark;
    }
    @media (prefers-color-scheme: dark) {
      main[data-theme="system"] {
        --demo-bg: #101713;
        --demo-surface: #1c2922;
        --demo-text: #edf4ef;
        --demo-border: #789688;
        --demo-primary: #a1dfbd;
        --demo-on-primary: #122c20;
        color-scheme: dark;
      }
    }
    main[data-theme="host"] {
      --demo-bg: #f4f0ff;
      --demo-text: #21142d;
      --demo-border: #8c769f;
      --demo-primary: #503271;
      --ng-ar-ds-surface: #f4f0ff;
      --ng-ar-ds-text: #21142d;
      --ng-ar-ds-primary: #503271;
      --ng-ar-ds-primary-hover: #392153;
      --ng-ar-ds-radius: .6rem;
    }
    .backup-modes {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: .6rem;
      margin-block-end: 1rem;
    }
    .backup-modes a, .dataset-actions button, select {
      box-sizing: border-box;
      min-width: 0;
      min-height: 44px;
      border: 1px solid var(--demo-border);
      border-radius: .6rem;
      background: var(--demo-surface);
      color: var(--demo-primary);
      font: inherit;
      cursor: pointer;
    }
    .backup-modes a, .dataset-actions button {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: .65rem .9rem;
      font-weight: 600;
      line-height: 1.3;
      text-align: center;
      text-decoration: none;
    }
    .backup-modes a.active, .dataset-actions .primary-action {
      background: var(--demo-primary);
      border-color: var(--demo-primary);
      color: var(--demo-on-primary);
    }
    .backup-modes a:hover, .dataset-actions button:not(:disabled):hover { filter: brightness(.94); }
    .preferences, .dataset-actions { display: flex; flex-wrap: wrap; gap: .6rem; }
    .preferences, .dataset {
      padding: 1rem;
      border: 1px solid var(--demo-border);
      border-radius: .75rem;
      background: var(--demo-surface);
    }
    .preferences { align-items: flex-end; margin-block-end: 1rem; gap: .8rem 1rem; }
    .preference-field {
      display: grid;
      gap: .35rem;
      flex: 1 1 9rem;
      min-width: 0;
      font-size: .875rem;
      font-weight: 600;
    }
    .select-wrap { position: relative; display: block; }
    .select-wrap::after {
      content: '';
      position: absolute;
      inset-inline-end: 1rem;
      top: 50%;
      width: .45rem;
      height: .45rem;
      border-right: 2px solid;
      border-bottom: 2px solid;
      transform: translateY(-70%) rotate(45deg);
      pointer-events: none;
    }
    select {
      appearance: none;
      width: 100%;
      padding: .55rem 2.5rem .55rem .8rem;
      color: var(--demo-text);
      font-size: 1rem;
      font-weight: 500;
    }
    select:hover { border-color: var(--demo-primary); }
    .checkbox-field {
      display: inline-flex;
      align-items: center;
      gap: .55rem;
      min-height: 44px;
      flex: 1 1 13rem;
      font-size: .9rem;
      cursor: pointer;
    }
    .checkbox-field input { width: 1.1rem; height: 1.1rem; margin: 0; flex: none; accent-color: var(--demo-primary); cursor: pointer; }
    :is(a, button, select, input):focus-visible {
      outline: 3px solid var(--demo-primary);
      outline-offset: 3px;
    }
    .dataset { margin-block-start: 1rem; overflow-wrap: anywhere; }
    .dataset h2 { margin: 0 0 .5rem; font-size: 1.1rem; }
    .dataset p, .dataset ul { margin-block: .5rem 1rem; line-height: 1.5; }
    .dataset-actions button { max-width: 100%; white-space: normal; }
    .dataset-actions button:disabled { opacity: .58; cursor: not-allowed; }
    .dataset p[role="status"] { margin: 0; }
    .dataset p[role="status"]:not(:empty) { margin-block-start: .8rem; }
    @media (max-width: 40rem) {
      .backup-modes { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .dataset-actions button { flex: 1 1 12rem; }
    }
    @media (forced-colors: active) {
      select { appearance: auto; padding-inline-end: .8rem; }
      .select-wrap::after { display: none; }
      .backup-modes a.active { border: 2px solid Highlight; }
    }`,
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
  const passwordPolicy = { minimumLength: 16, maximumLength: 128, requireUppercase: true,
    requireLowercase: true, requireSpecialCharacter: true, rejectWeakPasswords: true };
  return { path, component: BackupSuiteDemo, providers: [
    { provide: DEMO_DATASET, useValue: dataset },
    ...provideBackup({ appName: 'Demo notes', adapter: dataset.adapter, prefix: 'notes',
      manual: mode === 'dropbox' ? false : { requireEncryptedRestore, passwordPolicy },
      dropbox: transport ? {
        namespace: 'notes-demo', directory: '/notes-demo', prefix: 'notes', requireEncryptedRestore, passwordPolicy,
        passwordProtection: true,
      } : undefined,
    }, transport),
  ] };
}

export const backupSuiteRoutes: Routes = [demo('manual', 'manual'), demo('dropbox', 'dropbox'), demo('encrypted', 'combined', true), demo('', 'combined')];
