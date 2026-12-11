import { Component, Input, computed, signal } from '@angular/core';
import { DomSanitizer, SafeStyle } from '@angular/platform-browser';

import { SvgImage } from '../model/svg-image';
import { NgStyle } from '@angular/common';

@Component({
    selector: 'ng-ar-bg-svg',
    templateUrl: './bg-svg.component.html',
    styleUrls: ['./bg-svg.component.scss'],
    standalone: true,
    imports: [NgStyle]
})
export class BgSvgComponent {
  private readonly imagePath = signal<string | undefined>(undefined);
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

  @Input() get imgPath(): string { return this.imagePath()!; }
  set imgPath(value: string) { this.imagePath.set(value); }

  private readonly isRepeatState = signal(false);
  @Input() get isRepeat(): boolean { return this.isRepeatState(); }
  set isRepeat(value: boolean) { this.isRepeatState.set(value); }

  private readonly isFixedState = signal(true);
  @Input() get isFixed(): boolean { return this.isFixedState(); }
  set isFixed(value: boolean) { this.isFixedState.set(value); }

  private readonly isCentreState = signal(true);
  @Input() get isCentre(): boolean { return this.isCentreState(); }
  set isCentre(value: boolean) { this.isCentreState.set(value); }

  private readonly isFullState = signal(true);
  @Input() get isFull(): boolean { return this.isFullState(); }
  set isFull(value: boolean) { this.isFullState.set(value); }

  private readonly isMinHeightSetState = signal(true);
  @Input() get isMinHeightSet(): boolean { return this.isMinHeightSetState(); }
  set isMinHeightSet(value: boolean) { this.isMinHeightSetState.set(value); }

  get backgroundImageStyle(): SafeStyle { return this.customBackground() ?? this.imageStyle(); }
  set backgroundImageStyle(value: SafeStyle) { this.customBackground.set(value); }

  get bgImg(): SvgImage { return this.customImageStyle() ?? this.layout(); }
  set bgImg(value: SvgImage) { this.customImageStyle.set(value); }

  constructor(private sanitizer: DomSanitizer) {}
}
