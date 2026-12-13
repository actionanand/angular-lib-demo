import { Component, ElementRef, afterNextRender, computed, inject, input, signal, viewChild } from '@angular/core';
import { LucideCloudBackup, LucideDownload, LucideEye, LucideEyeOff, LucideLink, LucideRefreshCw,
  LucideUnplug, LucideX } from '@lucide/angular';
import { BackupEntry, SyncTheme, passwordFailures } from './contracts';
import { DropboxSyncService } from './dropbox-sync.service';
import { errorKeys, syncMessages, SyncLanguage, SyncMessage } from './messages';

@Component({
  selector: 'ng-ar-dropbox-sync',
  imports: [LucideCloudBackup, LucideDownload, LucideEye, LucideEyeOff, LucideLink, LucideRefreshCw,
    LucideUnplug, LucideX],
  templateUrl: './settings-panel.html',
  styleUrl: './settings-panel.css',
  host: { '[attr.data-ds-theme]': 'theme()', '[attr.lang]': 'locale()' },
})
export class DropboxSyncPanel {
  readonly sync = inject(DropboxSyncService);
  readonly language = input<string>('en');
  readonly fallbackLanguage = input<SyncLanguage>('en');
  readonly translations = input<Partial<Record<SyncMessage, string>>>({});
  readonly themeMode = input<SyncTheme>();
  readonly password = signal('');
  readonly nextPassword = signal('');
  readonly confirmation = signal('');
  readonly passwordVisible = signal(false);
  readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  readonly screen = signal<'restore' | 'conflict' | 'rotation'>('restore');
  readonly localReview = signal<BackupEntry | null>(null);
  readonly passwordRules = computed(() => passwordFailures(this.nextPassword(), this.sync.config.passwordPolicy));
  readonly locale = computed<SyncLanguage>(() => {
    const language = this.language().toLowerCase().split('-')[0];
    return language === 'en' || language === 'ta' || language === 'sa' ? language : this.fallbackLanguage();
  });

  readonly theme = computed(() => {
    const mode = this.themeMode() ?? this.sync.config.theme ?? 'host';
    return mode === 'host' ? this.sync.config.hostTheme?.() ?? 'system' : mode;
  });

  constructor() {
    afterNextRender(() => {
      if (this.sync.config.enabled !== false) this.perform(() => this.sync.refresh());
    });
  }

  text(key: SyncMessage): string {
    return this.translations()[key] ?? syncMessages[key][{ en: 0, ta: 1, sa: 2 }[this.locale()]];
  }

  errorText(): string | null {
    const error = this.sync.error();
    return error ? this.text(errorKeys[error]) : null;
  }

  perform(action: () => Promise<void>): void {
    // The service exposes a translated error category through its signal.
    void action().catch(() => undefined);
  }

  async review(file: BackupEntry): Promise<void> {
    await this.sync.previewRestore(file, this.password() || undefined);
    this.openDialog('restore');
  }

  async positiveAction(): Promise<void> {
    const screen = this.screen();
    this.dialog().nativeElement.close();
    if (screen === 'rotation') {
      const old = this.password();
      const next = this.nextPassword();
      const confirmation = this.confirmation();
      try {
        await this.sync.rotatePassword(old, next, confirmation);
        this.password.set(next);
      } finally {
        this.nextPassword.set('');
        this.confirmation.set('');
      }
    } else if (screen === 'conflict') {
      const file = this.localReview();
      this.localReview.set(null);
      if (file) await this.sync.keepLocal(file, this.password() || undefined);
    } else {
      await this.sync.restore('replace');
    }
  }

  dismiss(): void {
    this.dialog().nativeElement.close();
    this.sync.dismissRestore();
    this.localReview.set(null);
    this.nextPassword.set('');
    this.confirmation.set('');
  }

  openDialog(screen: 'restore' | 'conflict' | 'rotation'): void {
    this.screen.set(screen);
    this.dialog().nativeElement.showModal();
  }

  async disconnect(): Promise<void> {
    this.password.set('');
    this.dismiss();
    await this.sync.disconnect();
  }
}
