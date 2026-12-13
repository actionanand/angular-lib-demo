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
    <main>
      <h1>Dropbox Sync</h1>
      <p>Try backing up and restoring sample notes. This sandbox stores backups in memory and uses no Dropbox account.</p>
      <div class="workspace">
        <section aria-label="Sample notes">
          <h2>Sample notes</h2>
          <label>Note <input [value]="draft()" (input)="draft.set($event.target.value)" maxlength="500"></label>
          <button type="button" [disabled]="!draft().trim()" (click)="save()">{{ editing() ? 'Save note' : 'Add note' }}</button>
          <ul>@for (note of demo.notes(); track note.id) {
            <li><span>{{ note.text }}</span><div><button type="button" (click)="edit(note)">Edit</button>
              <button type="button" (click)="demo.remove(note.id)">Delete</button></div></li>
          }</ul>
          <button type="button" [disabled]="!sync.account() || sync.operation()" (click)="simulateRemoteChange()">
            Simulate another device’s backup
          </button>
          <h2>Theme playground</h2>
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
            <label>Corner radius <input type="range" min="0" max="32" [value]="radius()" (input)="radius.set($event.target.valueAsNumber)"></label>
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
    main { max-width: 75rem; margin: auto; padding: clamp(1rem, 4vw, 2.5rem); }
    h1 { margin: 0; }
    .workspace { display: grid; grid-template-columns: minmax(0,1fr) minmax(0,1.5fr); gap: 1.5rem; align-items: start; }
    .workspace > section { border: 1px solid #dde3dd; border-radius: 1rem; padding: 1rem; }
    .controls { display: grid; grid-template-columns: repeat(auto-fit,minmax(8rem,1fr)); gap: .75rem; }
    label { display: grid; gap: .25rem; }
    input, button, select { font: inherit; min-height: 2.5rem; }
    button { margin: .35rem .35rem 0 0; }
    li { margin-bottom: .6rem; overflow-wrap: anywhere; }
    pre { overflow: auto; }
    @media (max-width: 730px) { .workspace { grid-template-columns: minmax(0, 1fr); } }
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
