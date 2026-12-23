import { Component, inject, signal } from '@angular/core';
import {
  BackupEntry, DropboxDataAdapter, DropboxSyncError, DropboxSyncPanel, DropboxSyncService, MockDropboxTransport, provideDropboxSync,
  SyncTheme,
} from '@ng-ar/dropbox-sync';

interface Note { id: string; text: string; }

class DemoDropbox extends MockDropboxTransport {
  readonly offline = signal(false);
  readonly slow = signal(false);
  readonly interrupt = signal(false);
  readonly compression = signal(false);
  readonly protected = signal(false);
  constructor() { super('Sandbox account'); }

  override async list(directory: string, abort: AbortSignal): Promise<readonly BackupEntry[]> {
    if (this.offline()) throw new DropboxSyncError('network');
    return super.list(directory, abort);
  }

  override async create(path: string, bytes: Blob, abort: AbortSignal): Promise<BackupEntry> {
    if (this.offline()) throw new DropboxSyncError('network');
    if (this.interrupt()) {
      this.interrupt.set(false);
      throw new DropboxSyncError('network');
    }
    if (this.slow()) {
      await new Promise<void>((resolve, reject) => {
        abort.throwIfAborted();
        const timer = setTimeout(() => {
          abort.removeEventListener('abort', cancel);
          resolve();
        }, 2600);
        function cancel() {
          clearTimeout(timer);
          reject(new DropboxSyncError('cancelled'));
        }
        abort.addEventListener('abort', cancel, { once: true });
      });
    }
    return super.create(path, bytes, abort);
  }
}

class DemoNotes implements DropboxDataAdapter {
  readonly notes = signal<readonly Note[]>([{ id: 'sample', text: 'Review the next release.' }]);
  private revision = 0;

  save(id: string | null, text: string): void {
    this.revision++;
    if (id) this.notes.update(notes => notes.map(note => note.id === id ? { id, text } : note));
    else this.notes.update(notes => [...notes, { id: crypto.randomUUID(), text }]);
  }

  remove(id: string): void {
    this.revision++;
    this.notes.update(notes => notes.filter(note => note.id !== id));
  }

  async snapshot(signal: AbortSignal) {
    signal.throwIfAborted();
    const revision = String(this.revision);
    const json = JSON.stringify({ schema: 'demo-notes', version: 1,
      notes: [...this.notes()].sort((left, right) => left.id.localeCompare(right.id)) });
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(json)));
    return { revision, bytes: new Blob([json]), fingerprint: Array.from(digest, value =>
      value.toString(16).padStart(2, '0')).join('') };
  }

  async preview(bytes: Blob, signal: AbortSignal) {
    const notes = await this.decode(bytes);
    signal.throwIfAborted();
    return { summary: notes.length + ' notes in this demo backup.', canMerge: true };
  }

  async applyRestore(bytes: Blob, mode: 'replace' | 'merge', revision: string, signal: AbortSignal): Promise<void> {
    const restored = await this.decode(bytes);
    signal.throwIfAborted();
    if (String(this.revision) !== revision) throw new DropboxSyncError('local-changed');
    this.revision++;
    this.notes.set(mode === 'replace' ? restored : Array.from(new Map(
      [...this.notes(), ...restored].map(note => [note.id, note])).values()));
  }

  private async decode(bytes: Blob): Promise<Note[]> {
    if (bytes.size > 1024 * 1024) throw new DropboxSyncError('too-large');
    const payload: unknown = JSON.parse(await bytes.text());
    if (!payload || typeof payload !== 'object' || !('schema' in payload) || payload.schema !== 'demo-notes'
        || !('version' in payload) || payload.version !== 1 || !('notes' in payload) || !Array.isArray(payload.notes)) {
      throw new DropboxSyncError('invalid-backup');
    }
    const ids = new Set<string>();
    return payload.notes.map((value: unknown) => {
      if (!value || typeof value !== 'object' || !('id' in value) || typeof value.id !== 'string'
          || !value.id || ids.has(value.id) || !('text' in value) || typeof value.text !== 'string') {
        throw new DropboxSyncError('invalid-backup');
      }
      ids.add(value.id);
      return { id: value.id, text: value.text };
    });
  }
}

@Component({
  imports: [DropboxSyncPanel],
  providers: [
    { provide: DemoNotes, useFactory: () => new DemoNotes() },
    { provide: DemoDropbox, useFactory: () => new DemoDropbox() },
    ...provideDropboxSync(() => {
      const remote = inject(DemoDropbox);
      return {
        appName: 'Notes demo', namespace: 'notes-demo', directory: '/notes-demo',
        prefix: 'Notes', maximumBytes: 1024 * 1024, maxDecodedBackupBytes: 2 * 1024 * 1024,
        passwordPolicy: { minimumLength: 8, maximumLength: 18, requireUppercase: true, requireLowercase: true,
          requireNumber: true, requireSpecialCharacter: true, rejectWeakPasswords: true },
        get passwordProtection() { return remote.protected(); },
        get compressionEnabled() { return remote.compression(); },
        adapter: inject(DemoNotes),
      };
    }, () => inject(DemoDropbox), { memoryJournal: true }),
  ],
  template: `
    <main [attr.data-demo-theme]="theme()">
      <h1>Dropbox Sync demo</h1>
      <p>Try backing up and restoring sample notes. This sandbox stores backups in memory and uses no Dropbox account.</p>
      <div class="workspace">
        <ng-ar-dropbox-sync [themeMode]="theme()" [language]="language()"
            [style.--ng-ar-ds-primary]="primary() || null"
            [style.--ng-ar-ds-primary-contrast]="primary() ? '#fff' : null"
            [style.--ng-ar-ds-primary-hover]="primary() || null"
            [style.--ng-ar-ds-radius]="radius() + 'px'" />
        <section aria-label="Sample notes">
          <h2>Sample notes</h2>
          <div class="note-editor">
            <label>Note <input type="text" placeholder="Write a sample note" [value]="draft()" (input)="draft.set($event.target.value)" maxlength="500"></label>
            <button class="primary" type="button" [disabled]="!draft().trim()" (click)="save()">{{ editing() ? 'Save note' : 'Add note' }}</button>
          </div>
          <ul class="note-list">@for (note of demo.notes(); track note.id) {
            <li><span>{{ note.text }}</span><div class="note-actions"><button type="button" (click)="edit(note)">Edit</button>
              <button class="danger" type="button" (click)="demo.remove(note.id)">Delete</button></div></li>
          }</ul>
          <button class="simulate" type="button" [disabled]="!sync.account() || sync.operation()" (click)="simulateRemoteChange()">
            Simulate another device’s backup
          </button>
          <div class="scenario" aria-label="Backup scenarios">
            <label><input type="checkbox" [checked]="remote.protected()" (change)="remote.protected.set($event.target.checked)" /> Require password</label>
            <label><input type="checkbox" [checked]="remote.compression()" (change)="remote.compression.set($event.target.checked)" /> Compress backups</label>
            <label><input type="checkbox" [checked]="remote.offline()" (change)="remote.offline.set($event.target.checked)" /> Simulate network error</label>
            <label><input type="checkbox" [checked]="remote.slow()" (change)="remote.slow.set($event.target.checked)" /> Slow backup</label>
            <label><input type="checkbox" [checked]="remote.interrupt()" (change)="remote.interrupt.set($event.target.checked)" /> Interrupt next backup</label>
            <button type="button" [disabled]="sync.operation() || historySeeded() || remote.offline()" (click)="seedHistory()">Create password-protected demo history</button>
            @if (historySeeded()) { <small>Demo passwords are <code>Orbit!Demo7</code> for the latest and <code>Maple!Demo5</code> for the older backup.</small> }
          </div>
          <h2 class="theme-heading">Theme playground</h2>
          <div class="controls">
            <label>Mode <select #mode (change)="changeMode(mode.value)">
              <option value="host">Host</option><option value="system">System</option>
              <option value="light">Light</option><option value="dark">Dark</option>
            </select></label>
            <label>Palette <select #palette (change)="primary.set(palette.value)">
              <option value="">Premium Green</option><option value="#215ea6">Blue</option>
              <option value="#65428c">Purple</option><option value="#176c6a">Teal</option>
            </select></label>
            <label>Custom primary <input type="color" [value]="primary() || '#28684e'" (input)="primary.set($event.target.value)"></label>
            <label>Corner radius ({{ radius() }}px) <input type="range" min="0" max="32" [value]="radius()" (input)="radius.set($event.target.valueAsNumber)"></label>
            <label>Language <select #locale (change)="language.set(locale.value)">
              <option value="en">English</option><option value="ta">Tamil</option><option value="sa">Sanskrit</option>
            </select></label>
          </div>
          <pre><code>ng-ar-dropbox-sync {{ '{' }}
  --ng-ar-ds-primary: {{ primary() || '#28684e' }};
  --ng-ar-ds-radius: {{ radius() }}px;
{{ '}' }}</code></pre>
        </section>
      </div>
    </main>
  `,
  styles: `
    :host { display: block; }
    main {
      --d-bg: #f5f6f1; --d-card: #fff; --d-soft: #eef1eb;
      --d-text: #17251e; --d-muted: #5f6c65; --d-line: #dde3dd;
      --d-edge: #71877b; --d-green: #28684e; --d-on: #fff;
      --d-hover: #17523b; --d-tint: #e2efe8; --d-red: #a94440;
      color-scheme: light;
      max-width: 75rem; margin: auto; padding: clamp(1rem, 4vw, 2.5rem);
      background: var(--d-bg); color: var(--d-text); font: 1rem/1.5 system-ui, sans-serif;
    }
    main[data-demo-theme="dark"] {
      color-scheme: dark;
      --d-bg: #101713; --d-card: #17211c; --d-soft: #1f2c25;
      --d-text: #edf4ef; --d-muted: #a3b1a9; --d-line: #2e3d35;
      --d-edge: #84998c; --d-green: #65b890; --d-on: #10291e;
      --d-hover: #8fd0ae; --d-tint: #203b2f; --d-red: #efaaa5;
    }
    @media (prefers-color-scheme: dark) {
      main:not([data-demo-theme="light"]) {
        color-scheme: dark;
        --d-bg: #101713; --d-card: #17211c; --d-soft: #1f2c25;
        --d-text: #edf4ef; --d-muted: #a3b1a9; --d-line: #2e3d35;
        --d-edge: #84998c; --d-green: #65b890; --d-on: #10291e;
        --d-hover: #8fd0ae; --d-tint: #203b2f; --d-red: #efaaa5;
      }
    }
    h1 { margin: 0; font-size: 1.8rem; }
    main > p { color: var(--d-muted); margin: .5rem 0 1.5rem; }
    h2 { margin: 0 0 1rem; font-size: 1.15rem; }
    .workspace { display: grid; grid-template-columns: minmax(0,1.5fr) minmax(0,1fr); gap: 1.5rem; align-items: start; }
    section { min-width: 0; border: 1px solid var(--d-line); border-radius: 1rem; padding: 1.25rem; background: var(--d-card); }
    .note-editor, label { display: grid; gap: .5rem; min-width: 0; }
    .note-editor > button { justify-self: end; }
    label { font-size: .875rem; font-weight: 600; }
    input, select, button {
      box-sizing: border-box; min-width: 0; min-height: 44px;
      padding: .55rem .75rem; border: 1px solid var(--d-edge); border-radius: .6rem;
      background: var(--d-card); color: inherit; font: inherit;
    }
    input, select { width: 100%; font-size: 1rem; font-weight: 400; accent-color: var(--d-green); }
    input::placeholder { color: var(--d-muted); }
    select, input[type="color"], input[type="range"], button { cursor: pointer; }
    input[type="color"] { padding: .3rem; }
    input[type="range"] { padding: 0; border: 0; background: transparent; }
    button { background: var(--d-soft); font-size: .9rem; font-weight: 600; }
    button:hover:not(:disabled) { background: var(--d-tint); border-color: var(--d-green); }
    button.primary { background: var(--d-green); color: var(--d-on); border-color: var(--d-green); }
    button.primary:hover:not(:disabled) { background: var(--d-hover); }
    button.danger { background: var(--d-card); color: var(--d-red); border-color: var(--d-red); }
    button.danger:hover:not(:disabled) { border-color: var(--d-red); }
    button:disabled { color: var(--d-muted); background: var(--d-soft); border-color: var(--d-line); cursor: not-allowed; }
    :is(button, input, select):focus-visible { outline: 3px solid var(--d-green); outline-offset: 2px; }
    .note-list { list-style: none; padding: 0; margin: 1rem 0; display: grid; gap: .65rem; }
    .note-list li, .note-actions { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; }
    .note-list li { justify-content: space-between; padding: .75rem; border: 1px solid var(--d-line); border-radius: .75rem; background: var(--d-soft); }
    .note-list span { flex: 1 1 9rem; min-width: 0; overflow-wrap: anywhere; }
    .simulate { width: 100%; }
    .scenario { display: grid; gap: .35rem; margin-block: .8rem; }
    .scenario label { display: flex; align-items: center; min-height: 44px; }
    .scenario input { width: 19px; height: 19px; min-height: 19px; margin: 0; }
    .theme-heading { margin: 1.5rem 0 1rem; padding-top: 1.25rem; border-top: 1px solid var(--d-line); }
    .controls { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 9rem), 1fr)); gap: .75rem; }
    pre { padding: .85rem; margin: 1rem 0 0; border-radius: .6rem; background: var(--d-soft); overflow: auto; font-size: .8rem; }
    @media (max-width: 730px) { .workspace { grid-template-columns: minmax(0,1fr); } }
  `,
})
export class DropboxSyncDemoComponent {
  readonly demo = inject(DemoNotes);
  readonly sync = inject(DropboxSyncService);
  readonly remote = inject(DemoDropbox);
  readonly historySeeded = signal(false);
  readonly draft = signal('');
  readonly editing = signal<string | null>(null);
  readonly theme = signal<SyncTheme>('host');
  readonly primary = signal('');
  readonly radius = signal(16);
  readonly language = signal('en');

  changeMode(value: string): void {
    if (value === 'host' || value === 'system' || value === 'light' || value === 'dark') this.theme.set(value);
  }

  save(): void {
    if (!this.draft().trim()) return;
    this.demo.save(this.editing(), this.draft().trim());
    this.editing.set(null);
    this.draft.set('');
  }

  edit(note: Note): void {
    this.editing.set(note.id);
    this.draft.set(note.text);
  }

  async seedHistory(): Promise<void> {
    try {
      if (!this.sync.account()) await this.sync.connect();
      if (this.sync.history().length) return;
      this.remote.protected.set(true);
      const older = 'Maple!Demo5';
      const latest = 'Orbit!Demo7';
      await this.sync.createBackup(older, older);
      this.demo.save(null, 'A second revision from this demo.');
      await this.sync.rotatePassword(older, latest, latest);
      await this.sync.disconnect();
      this.historySeeded.set(true);
    } catch {
      // The component renders the service error for retry.
    }
  }

  async simulateRemoteChange(): Promise<void> {
    const signal = new AbortController().signal;
    const payload = new Blob([JSON.stringify({
      schema: 'demo-notes', version: 1, notes: [{ id: 'other-device', text: 'A note from another device.' }],
    })]);
    try {
      await this.remote.create('/notes-demo/Notes-' + Date.now() + '-' + crypto.randomUUID() + '.ards', payload, signal);
    } finally {
      await this.sync.syncNow().catch(() => undefined);
    }
  }
}
