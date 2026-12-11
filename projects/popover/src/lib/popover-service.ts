import { Component, Injectable, InjectionToken, Injector, TemplateRef, Type, inject } from '@angular/core';
import { ConnectedPosition, Overlay, OverlayRef } from '@angular/cdk/overlay';
import { ComponentPortal } from '@angular/cdk/portal';
import { ReplaySubject, Subscription } from 'rxjs';
import { CdkTrapFocus } from '@angular/cdk/a11y';
import { NgSwitch, NgSwitchCase, NgTemplateOutlet, NgComponentOutlet } from '@angular/common';

export type ArPopoverContent<D = unknown, R = unknown> = string | TemplateRef<ArPopoverTemplateContext<D, R>> | Type<unknown>;
export interface ArPopoverTemplateContext<D, R> {
  $implicit: D | undefined;
  data: D | undefined;
  close: (result?: R) => void;
}
export interface ArPopoverOptions<D = unknown, R = unknown> {
  origin: HTMLElement;
  content: ArPopoverContent<D, R>;
  data?: D;
  width?: string | number;
  height?: string | number;
  backdropClass?: string;
  hasBackdrop?: boolean;
  closeOnBackdrop?: boolean;
  closeOnEscape?: boolean;
  panelClass?: string | string[];
  positions?: ConnectedPosition[];
}
export type ArPopoverCloseReason = 'close' | 'backdropClick' | 'escape' | 'detach';
export interface ArPopoverCloseEvent<R> { type: ArPopoverCloseReason; data?: R; }
export const AR_POPOVER_DATA = new InjectionToken<unknown>('AR_POPOVER_DATA');

export class ArPopoverRef<D = unknown, R = unknown> {
  private subject = new ReplaySubject<ArPopoverCloseEvent<R>>(1);
  readonly afterClosed$ = this.subject.asObservable();
  private subscriptions = new Subscription();
  private finished = false;
  constructor(readonly overlay: OverlayRef, readonly content: ArPopoverContent<D, R>, readonly data: D | undefined, options: ArPopoverOptions<D, R>) {
    this.subscriptions.add(overlay.backdropClick().subscribe(() => {
      if (options.closeOnBackdrop !== false) this.finish('backdropClick');
    }));
    this.subscriptions.add(overlay.keydownEvents().subscribe(event => {
      if (event.key === 'Escape' && options.closeOnEscape !== false) { event.preventDefault(); this.finish('escape'); }
    }));
    this.subscriptions.add(overlay.detachments().subscribe(() => this.finish('detach')));
  }
  close(result?: R): void { this.finish('close', result); }
  private finish(type: ArPopoverCloseReason, data?: R): void {
    if (this.finished) return;
    this.finished = true;
    this.subscriptions.unsubscribe();
    this.overlay.dispose();
    this.subject.next({type, data});
    this.subject.complete();
  }
}

@Component({
    selector: 'ng-ar-popover-content',
    template: '<div class="ar-service-popover" role="dialog" aria-label="Popover" cdkTrapFocus [cdkTrapFocusAutoCapture]="true"><ng-container [ngSwitch]="kind"><div *ngSwitchCase="\'text\'">{{ text }}</div><ng-container *ngSwitchCase="\'template\'"><ng-container *ngTemplateOutlet="template; context: context"></ng-container></ng-container><ng-container *ngSwitchCase="\'component\'"><ng-container *ngComponentOutlet="component; injector: injector"></ng-container></ng-container></ng-container></div>',
    styles: ['.ar-service-popover{box-sizing:border-box;background:white;color:#16392d;border:1px solid #d2e3d9;border-radius:10px;padding:1rem;max-width:90vw;max-height:80vh;overflow:auto;box-shadow:0 6px 24px #0002}'],
    standalone: true,
    imports: [CdkTrapFocus, NgSwitch, NgSwitchCase, NgTemplateOutlet, NgComponentOutlet]
})
export class ArPopoverContentComponent {
  readonly ref = inject(ArPopoverRef);
  readonly injector = inject(Injector);
  readonly kind = typeof this.ref.content === 'string' ? 'text' : this.ref.content instanceof TemplateRef ? 'template' : 'component';
  readonly text = typeof this.ref.content === 'string' ? this.ref.content : '';
  readonly template = this.ref.content instanceof TemplateRef ? this.ref.content : null;
  readonly component = typeof this.ref.content === 'function' ? this.ref.content : null;
  readonly context = { $implicit: this.ref.data, data: this.ref.data, close: (value?: unknown) => this.ref.close(value) };
}

@Injectable({providedIn: 'root'})
export class ArPopoverService {
  constructor(private overlay: Overlay, private injector: Injector) {}
  open<D = unknown, R = unknown>(options: ArPopoverOptions<D, R>): ArPopoverRef<D, R> {
    const positions: ConnectedPosition[] = options.positions || [
      {originX:'center', originY:'bottom', overlayX:'center', overlayY:'top', offsetY:8},
      {originX:'center', originY:'top', overlayX:'center', overlayY:'bottom', offsetY:-8},
      {originX:'end', originY:'center', overlayX:'start', overlayY:'center', offsetX:8},
      {originX:'start', originY:'center', overlayX:'end', overlayY:'center', offsetX:-8}
    ];
    const overlay = this.overlay.create({
      positionStrategy: this.overlay.position().flexibleConnectedTo(options.origin).withPositions(positions).withFlexibleDimensions(false),
      scrollStrategy: this.overlay.scrollStrategies.reposition(),
      width: options.width, height: options.height, hasBackdrop: options.hasBackdrop !== false,
      backdropClass: options.backdropClass || 'cdk-overlay-transparent-backdrop', panelClass: options.panelClass
    });
    const ref = new ArPopoverRef<D, R>(overlay, options.content, options.data, options);
    const injector = Injector.create({parent: this.injector, providers: [{provide: ArPopoverRef, useValue: ref}, {provide: AR_POPOVER_DATA, useValue: options.data}]});
    try { overlay.attach(new ComponentPortal(ArPopoverContentComponent, null, injector)); } catch (error) { ref.close(); throw error; }
    return ref;
  }
}
