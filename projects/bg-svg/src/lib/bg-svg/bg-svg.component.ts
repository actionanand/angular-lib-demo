import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { DomSanitizer, SafeStyle } from '@angular/platform-browser';

import { SvgImage } from '../model/svg-image';
import { NgStyle } from '@angular/common';

@Component({
    selector: 'ng-ar-bg-svg',
    templateUrl: './bg-svg.component.html',
    styleUrls: ['./bg-svg.component.scss'],
    imports: [NgStyle]
})
export class BgSvgComponent {
  readonly imagePathInput = input<string | undefined>(undefined, { alias: 'imgPath' });
  private readonly imagePath = linkedSignal(() => this.imagePathInput());
  private readonly customBackground = signal<SafeStyle | undefined>(undefined);
  private readonly customImageStyle = signal<SvgImage | undefined>(undefined);
  private readonly imageStyle = computed(() => {
    const path = this.imagePath();
    return this.sanitizer.bypassSecurityTrustStyle(`background-image: url(${path})`);
  });
  private readonly layout = computed<SvgImage>(() => ({
    'background-repeat': this.isRepeat ? 'repeat' : 'no-repeat',
    'background-attachment': this.isFixed ? 'fixed' : 'scroll',
    'background-position': this.isCentre ? 'center' : 'inherit',
    'background-size': this.isFull ? 'cover' : 'auto',
    'min-height': this.isMinHeightSet ? '100vh' : 'auto'
  }));

  get imgPath(): string { return this.imagePath()!; }
  set imgPath(value: string) { this.imagePath.set(value); }

  readonly isRepeatInput = input(false, { alias: 'isRepeat' });
  private readonly isRepeatState = linkedSignal(() => this.isRepeatInput());
  get isRepeat(): boolean { return this.isRepeatState(); }
  set isRepeat(value: boolean) { this.isRepeatState.set(value); }

  readonly isFixedInput = input(true, { alias: 'isFixed' });
  private readonly isFixedState = linkedSignal(() => this.isFixedInput());
  get isFixed(): boolean { return this.isFixedState(); }
  set isFixed(value: boolean) { this.isFixedState.set(value); }

  readonly isCentreInput = input(true, { alias: 'isCentre' });
  private readonly isCentreState = linkedSignal(() => this.isCentreInput());
  get isCentre(): boolean { return this.isCentreState(); }
  set isCentre(value: boolean) { this.isCentreState.set(value); }

  readonly isFullInput = input(true, { alias: 'isFull' });
  private readonly isFullState = linkedSignal(() => this.isFullInput());
  get isFull(): boolean { return this.isFullState(); }
  set isFull(value: boolean) { this.isFullState.set(value); }

  readonly isMinHeightSetInput = input(true, { alias: 'isMinHeightSet' });
  private readonly isMinHeightSetState = linkedSignal(() => this.isMinHeightSetInput());
  get isMinHeightSet(): boolean { return this.isMinHeightSetState(); }
  set isMinHeightSet(value: boolean) { this.isMinHeightSetState.set(value); }

  get backgroundImageStyle(): SafeStyle { return this.customBackground() ?? this.imageStyle(); }
  set backgroundImageStyle(value: SafeStyle) { this.customBackground.set(value); }

  get bgImg(): SvgImage { return this.customImageStyle() ?? this.layout(); }
  set bgImg(value: SvgImage) { this.customImageStyle.set(value); }

  private readonly sanitizer = inject(DomSanitizer);
}
