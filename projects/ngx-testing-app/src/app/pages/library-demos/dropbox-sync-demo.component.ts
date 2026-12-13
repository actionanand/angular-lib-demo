import { Component, inject, signal } from '@angular/core';
import {
  DropboxDataAdapter, DropboxSyncError, DropboxSyncPanel, DropboxSyncService, MockDropboxTransport, provideDropboxSync,
  SyncTheme,
} from '@ng-ar/dropbox-sync';

interface Note { id: string; text: string; }

class DemoDropbox extends MockDropboxTransport {
  constructor() { super('Sandbox account'); }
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
    ...provideDropboxSync(() => ({
      appName: 'Notes demo', namespace: 'notes-demo', directory: '/notes-demo',
      prefix: 'Notes', maximumBytes: 1024 * 1024, adapter: inject(DemoNotes),
    }), () => inject(DemoDropbox)),
  ],
  template: `
    <main [attr.data-demo-theme]="theme()">
      <h1>Dropbox Sync</h1>
      <p>Try backing up and restoring sample notes. This sandbox stores backups in memory and uses no Dropbox account.</p>
      <div class="workspace">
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
        <ng-ar-dropbox-sync [themeMode]="theme()" [language]="language()"
            [style.--ng-ar-ds-primary]="primary() || null"
            [style.--ng-ar-ds-primary-contrast]="primary() ? '#fff' : null"
            [style.--ng-ar-ds-primary-hover]="primary() || null"
            [style.--ng-ar-ds-radius]="radius() + 'px'" />
      </div>
    </main>
  `,
  styles: `
    :host { display: block; }
    main {
      --demo-bg: #f5f6f1;
      --demo-surface: #fff;
      --demo-alt: #eef1eb;
      --demo-text: #17251e;
      --demo-muted: #5f6c65;
      --demo-border: #dde3dd;
      --demo-control-border: #71877b;
      --demo-primary: #28684e;
      --demo-hover: #17523b;
      --demo-on-primary: #fff;
      --demo-soft: #e2efe8;
      --demo-danger: #a94440;
      --demo-danger-soft: #fbe7e5;
      --demo-shadow: 0 10px 30px #23362d0c;
      box-sizing: border-box;
      max-width: 75rem;
      margin: auto;
      padding: clamp(1rem, 4vw, 2.5rem);
      color-scheme: light;
      color: var(--demo-text);
      background: var(--demo-bg);
      font: 400 1rem/1.5 system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    }
    main[data-demo-theme="dark"] {
      color-scheme: dark;
      --demo-bg: #101713;
      --demo-surface: #17211c;
      --demo-alt: #1f2c25;
      --demo-text: #edf4ef;
      --demo-muted: #a3b1a9;
      --demo-border: #2e3d35;
      --demo-control-border: #84998c;
      --demo-primary: #65b890;
      --demo-hover: #8fd0ae;
      --demo-on-primary: #10291e;
      --demo-soft: #203b2f;
      --demo-danger: #efaaa5;
      --demo-danger-soft: #472927;
      --demo-shadow: none;
    }
    @media (prefers-color-scheme: dark) {
      main[data-demo-theme="system"], main[data-demo-theme="host"] {
        color-scheme: dark;
        --demo-bg: #101713;
        --demo-surface: #17211c;
        --demo-alt: #1f2c25;
        --demo-text: #edf4ef;
        --demo-muted: #a3b1a9;
        --demo-border: #2e3d35;
        --demo-control-border: #84998c;
        --demo-primary: #65b890;
        --demo-hover: #8fd0ae;
        --demo-on-primary: #10291e;
        --demo-soft: #203b2f;
        --demo-danger: #efaaa5;
        --demo-danger-soft: #472927;
        --demo-shadow: none;
      }
    }
    h1 { margin: 0; font-size: clamp(1.65rem, 4vw, 2rem); line-height: 1.25; }
    main > p { color: var(--demo-muted); margin: .5rem 0 1.5rem; }
    h2 { font-size: 1.15rem; line-height: 1.35; margin: 0 0 1rem; font-weight: 650; }
    .workspace { display: grid; grid-template-columns: minmax(0,1fr) minmax(0,1.5fr); gap: 1.5rem; align-items: start; }
    .workspace > section {
      min-width: 0;
      border: 1px solid var(--demo-border);
      border-radius: 1rem;
      padding: clamp(1rem, 3vw, 1.5rem);
      background: var(--demo-surface);
      box-shadow: var(--demo-shadow);
    }
    .note-editor { display: grid; gap: .65rem; }
    .note-editor > button { justify-self: end; }
    label { display: grid; gap: .4rem; min-width: 0; font-size: .875rem; font-weight: 600; }
    input, button, select { box-sizing: border-box; min-width: 0; font: inherit; color: inherit; }
    input, select {
      width: 100%;
      min-height: 44px;
      padding: .55rem .75rem;
      border: 1px solid var(--demo-control-border);
      border-radius: .6rem;
      background: var(--demo-surface);
      font-size: 1rem;
      font-weight: 400;
      accent-color: var(--demo-primary);
    }
    input::placeholder { color: var(--demo-muted); }
    input:hover, select:hover { border-color: var(--demo-primary); }
    select { cursor: pointer; }
    input[type="color"] { padding: .3rem; cursor: pointer; }
    input[type="color"]::-webkit-color-swatch-wrapper { padding: 0; }
    input[type="color"]::-webkit-color-swatch { border: 0; border-radius: .3rem; }
    input[type="color"]::-moz-color-swatch { border: 0; border-radius: .3rem; }
    input[type="range"] { padding: 0; border: 0; background: transparent; cursor: pointer; }
    button {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-height: 44px;
      padding: .55rem .9rem;
      border: 1px solid var(--demo-control-border);
      border-radius: .6rem;
      background: var(--demo-alt);
      color: var(--demo-text);
      font-size: .9rem;
      font-weight: 600;
      text-align: center;
      cursor: pointer;
      transition: background-color .15s ease, border-color .15s ease;
    }
    button:not(:disabled):hover { background: var(--demo-soft); border-color: var(--demo-primary); }
    button.primary { background: var(--demo-primary); color: var(--demo-on-primary); border-color: var(--demo-primary); }
    button.primary:not(:disabled):hover { background: var(--demo-hover); border-color: var(--demo-hover); }
    button.danger { color: var(--demo-danger); background: var(--demo-surface); border-color: var(--demo-danger); }
    button.danger:not(:disabled):hover { color: var(--demo-danger); background: var(--demo-danger-soft); border-color: var(--demo-danger); }
    button:disabled { color: var(--demo-muted); background: var(--demo-alt); border-color: var(--demo-border); cursor: not-allowed; }
    button:focus-visible, input:focus-visible, select:focus-visible { outline: 3px solid var(--demo-primary); outline-offset: 2px; }
    .note-list { list-style: none; padding: 0; margin: 1rem 0; display: grid; gap: .65rem; }
    .note-list li {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: .65rem;
      padding: .75rem;
      border: 1px solid var(--demo-border);
      border-radius: .75rem;
      background: var(--demo-alt);
    }
    .note-list li > span { flex: 1 1 9rem; min-width: 0; overflow-wrap: anywhere; }
    .note-actions { display: flex; flex-wrap: wrap; gap: .4rem; }
    .note-actions button { background: var(--demo-surface); }
    .simulate { width: 100%; margin: 0; }
    .theme-heading { margin: 1.5rem 0 1rem; padding-top: 1.25rem; border-top: 1px solid var(--demo-border); }
    .controls { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 9rem), 1fr)); gap: 1rem .75rem; align-items: start; }
    pre {
      margin: 1rem 0 0;
      padding: .85rem;
      border: 1px solid var(--demo-border);
      border-radius: .6rem;
      background: var(--demo-alt);
      color: var(--demo-text);
      overflow: auto;
      font-size: .8rem;
      line-height: 1.55;
    }
    @media (max-width: 730px) { .workspace { grid-template-columns: minmax(0, 1fr); } }
    @media (prefers-reduced-motion: reduce) { button { transition: none; } }
  `,
})
export class DropboxSyncDemoComponent {
  readonly demo = inject(DemoNotes);
  readonly sync = inject(DropboxSyncService);
  private readonly remote = inject(DemoDropbox);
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

  async simulateRemoteChange(): Promise<void> {
    const signal = new AbortController().signal;
    const payload = new Blob([JSON.stringify({
      schema: 'demo-notes', version: 1, notes: [{ id: 'other-device', text: 'A note from another device.' }],
    })]);
    await this.remote.create('/notes-demo/Notes-' + Date.now() + '-' + crypto.randomUUID() + '.ards', payload, signal);
    await this.sync.syncNow().catch(() => undefined);
  }
}
