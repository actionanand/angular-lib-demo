import { Component, EventEmitter, Input, OnDestroy, Output, TemplateRef, viewChild, ViewEncapsulation, ElementRef, ChangeDetectionStrategy, ChangeDetectorRef, input, linkedSignal, NgZone, booleanAttribute, inject } from '@angular/core';


import { coerceBooleanProperty } from '@angular/cdk/coercion';
import { ESCAPE } from '@angular/cdk/keycodes';

import { ArPopoverPositionX, ArPopoverPositionY, ArPopoverTriggerEvent, ArPopoverScrollStrategy } from './popover-types';
import { throwArPopoverInvalidPositionX, throwArPopoverInvalidPositionY } from './popover-errors';
import { ArPopoverPanel } from './popover-interfaces';
import { NgClass, NgStyle } from '@angular/common';
import { CdkTrapFocus } from '@angular/cdk/a11y';
import { PopoverArrow, PopoverArrowEdge } from './popover-arrow';
import { ActivePopoverArrow } from './popover-interfaces';

@Component({
    selector: 'ng-ar-popover',
    templateUrl: './popover.html',
    styleUrls: ['./popover.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    exportAs: 'arPopover',
    host: { '[attr.role]': 'role' },
    imports: [NgClass, NgStyle, CdkTrapFocus, PopoverArrow]
})
export class ArPopover implements ArPopoverPanel, OnDestroy {
  private _elementRef = inject(ElementRef);
  zone = inject(NgZone);
  private _changeDetectorRef = inject(ChangeDetectorRef);
 // tslint:disable-line:component-class-suffix

  role = 'dialog';

  /** Settings for popover, view setters and getters for more detail */
  private _positionX: ArPopoverPositionX = 'after';
  private _positionY: ArPopoverPositionY = 'below';
  readonly triggerEventInput = input<ArPopoverTriggerEvent>('hover', { alias: 'arPopoverTriggerOn' });
  private readonly _triggerEvent = linkedSignal(() => this.triggerEventInput());
  readonly scrollStrategyInput = input<ArPopoverScrollStrategy>('reposition', { alias: 'arPopoverScrollStrategy' });
  private readonly _scrollStrategy = linkedSignal(() => this.scrollStrategyInput());
  readonly enterDelayInput = input(200, { alias: 'arPopoverEnterDelay' });
  private readonly _enterDelay = linkedSignal(() => this.enterDelayInput());
  readonly leaveDelayInput = input(200, { alias: 'arPopoverLeaveDelay' });
  private readonly _leaveDelay = linkedSignal(() => this.leaveDelayInput());
  private _overlapTrigger = true;
  readonly disableAnimationInput = input(false, { alias: 'arPopoverDisableAnimation', transform: booleanAttribute });
  private readonly _disableAnimation = linkedSignal(() => this.disableAnimationInput());
  readonly targetOffsetXInput = input(0, { alias: 'arPopoverOffsetX' });
  private readonly _targetOffsetX = linkedSignal(() => this.targetOffsetXInput());
  readonly targetOffsetYInput = input(0, { alias: 'arPopoverOffsetY' });
  private readonly _targetOffsetY = linkedSignal(() => this.targetOffsetYInput());
  private _arrowOffsetX = 20;
  private _arrowWidth = 8;
  private _arrowColor = 'var(--ar-popover-background, #fff)';
  readonly closeOnClickInput = input(true, { alias: 'arPopoverCloseOnClick', transform: booleanAttribute });
  private readonly _closeOnClick = linkedSignal(() => this.closeOnClickInput());
  readonly focusTrapEnabledInput = input(true, { alias: 'arFocusTrapEnabled', transform: booleanAttribute });
  private readonly _focusTrapEnabled = linkedSignal(() => this.focusTrapEnabledInput());
  readonly focusTrapAutoCaptureEnabledInput = input(true, { alias: 'arFocusTrapAutoCaptureEnabled', transform: booleanAttribute });
  private readonly _focusTrapAutoCaptureEnabled = linkedSignal(() => this.focusTrapAutoCaptureEnabledInput());

  /** Config object to be passed into the popover's ngClass */
  _classList: {[key: string]: boolean} = {};

  // TODO: Write comment description
  /** */
  public containerPositioning = false;

  /** Closing disabled on popover */
  public closeDisabled = false;

  /** Config object to be passed into the popover's arrow ngStyle */
  public popoverPanelStyles: Record<string, string> = {};

  private activeArrow?: ActivePopoverArrow;
  private resolvedArrowEdge?: PopoverArrowEdge;
  arrowAlignment: 'start' | 'end' = 'start';

  readonly surface = input(false, {alias: 'arPopoverSurface', transform: booleanAttribute});

  private _showArrow = true;
  @Input({alias: 'arPopoverShowArrow', transform: booleanAttribute})
  get showArrow(): boolean { return this._showArrow; }
  set showArrow(value: boolean) {
    this._showArrow = value;
    this.setCurrentStyles();
  }

  get arrowSize(): number {
    const width = Number(this.activeArrow?.width ?? this.arrowWidth);
    return Number.isFinite(width) ? Math.max(0, width) : 0;
  }

  get effectiveArrowOffset(): number { return this.activeArrow?.offset ?? this.arrowOffsetX; }
  get effectiveArrowColor(): string { return this.activeArrow?.color || this.arrowColor; }

  get visibleArrowEdge(): PopoverArrowEdge | undefined {
    if (this.overlapTrigger || !(this.activeArrow?.show ?? this.showArrow) || !this.arrowSize) return undefined;
    return this.resolvedArrowEdge ?? (this.positionY === 'above' ? 'bottom' : 'top');
  }

  /** @internal */
  _setActiveArrow(config?: ActivePopoverArrow): void {
    this.activeArrow = config;
    if (!config) this.resolvedArrowEdge = undefined;
    this.setCurrentStyles();
  }

  /** @internal */
  _setResolvedArrow(edge: PopoverArrowEdge | undefined, align: 'start' | 'end'): void {
    this.resolvedArrowEdge = edge;
    this.arrowAlignment = align;
    this._changeDetectorRef.markForCheck();
  }

  /** Config object to be passed into the popover's content ngStyle */
  public popoverContentStyles: Record<string, string> = {};

  /** Position of the popover in the X axis. */
  @Input('arPopoverPositionX')
  get positionX() { return this._positionX; }
  set positionX(value: ArPopoverPositionX) {
    if (value !== 'before' && value !== 'after') {
      throwArPopoverInvalidPositionX();
    }
    this._positionX = value;
    this.setPositionClasses();
  }

  /** Position of the popover in the Y axis. */
  @Input('arPopoverPositionY')
  get positionY() { return this._positionY; }
  set positionY(value: ArPopoverPositionY) {
    if (value !== 'above' && value !== 'below') {
      throwArPopoverInvalidPositionY();
    }
    this._positionY = value;
    this.setPositionClasses();
  }

  /** Popover trigger event */
  get triggerEvent(): ArPopoverTriggerEvent { return this._triggerEvent(); }
  set triggerEvent(value: ArPopoverTriggerEvent) { this._triggerEvent.set(value); }

  /** Popover scroll strategy */
  get scrollStrategy(): ArPopoverScrollStrategy { return this._scrollStrategy(); }
  set scrollStrategy(value: ArPopoverScrollStrategy) { this._scrollStrategy.set(value); }

  /** Popover enter delay */
  get enterDelay(): number { return this._enterDelay(); }
  set enterDelay(value: number) { this._enterDelay.set(value); }

  /** Popover leave delay */
  get leaveDelay(): number { return this._leaveDelay(); }
  set leaveDelay(value: number) { this._leaveDelay.set(value); }

  /** Popover overlap trigger */
  @Input('arPopoverOverlapTrigger')
  get overlapTrigger(): boolean { return this._overlapTrigger; }
  set overlapTrigger(value: boolean) { this._overlapTrigger = value; this.setCurrentStyles(); }

  /** Popover target offset x */
  get targetOffsetX(): number { return this._targetOffsetX(); }
  set targetOffsetX(value: number) { this._targetOffsetX.set(value); }

  /** Popover target offset y */
  get targetOffsetY(): number { return this._targetOffsetY(); }
  set targetOffsetY(value: number) { this._targetOffsetY.set(value); }

  /** Popover arrow offset x */
  @Input('arPopoverArrowOffsetX')
  get arrowOffsetX(): number { return this._arrowOffsetX; }
  set arrowOffsetX(value: number) { this._arrowOffsetX = value; this.setCurrentStyles(); }

  /** Popover arrow width */
  @Input('arPopoverArrowWidth')
  get arrowWidth(): number { return this._arrowWidth; }
  set arrowWidth(value: number) { this._arrowWidth = value; this.setCurrentStyles(); }

  /** Arrow fill; defaults to the shared surface color with a white fallback. */
  @Input('arPopoverArrowColor')
  get arrowColor(): string { return this._arrowColor; }
  set arrowColor(value: string) {
    this._arrowColor = value;
    this.setCurrentStyles();
  }

  /**
   * Popover container close on click
   * default: true
   */
  get closeOnClick(): boolean { return this._closeOnClick(); }
  set closeOnClick(value: boolean) { this._closeOnClick.set(coerceBooleanProperty(value)); }

  /**
   * Disable the panel’s native entry and exit animations
   * default: false
   */
  get disableAnimation(): boolean { return this._disableAnimation(); }
  set disableAnimation(value: boolean) { this._disableAnimation.set(coerceBooleanProperty(value)); }

  /**
   * Popover focus trap using cdkTrapFocus
   * default: true
   */
  get focusTrapEnabled(): boolean { return this._focusTrapEnabled(); }
  set focusTrapEnabled(value: boolean) { this._focusTrapEnabled.set(coerceBooleanProperty(value)); }

  /**
   * Popover focus trap auto capture using cdkTrapFocusAutoCapture
   * default: true
   */
  get focusTrapAutoCaptureEnabled(): boolean { return this._focusTrapAutoCaptureEnabled(); }
  set focusTrapAutoCaptureEnabled(value: boolean) { this._focusTrapAutoCaptureEnabled.set(coerceBooleanProperty(value)); }

  /**
   * This method takes classes set on the host ng-ar-popover element and applies them on the
   * popover template that displays in the overlay container.  Otherwise, it's difficult
   * to style the containing popover from outside the component.
   * @param classes list of class names
   */
  @Input('class')
  set panelClass(classes: string) {
    if (classes && classes.length) {
      this._classList = classes.split(' ').reduce((obj: any, className: string) => {
        obj[className] = true;
        return obj;
      }, {});

      this._elementRef.nativeElement.className = '';
      this.setPositionClasses();
    }
  }

  /**
   * This method takes classes set on the host ng-ar-popover element and applies them on the
   * popover template that displays in the overlay container.  Otherwise, it's difficult
   * to style the containing popover from outside the component.
   * @deprecated Use `panelClass` instead.
   */
  @Input()
  get classList(): string { return Object.keys(this._classList).filter(name => this._classList[name] && !name.startsWith('ng-ar-popover-')).join(' '); }
  set classList(classes: string) { this.panelClass = classes; }

  /** Event emitted when the popover is closed. */
  @Output() close = new EventEmitter<void>();

  private readonly portalTemplate = viewChild.required(TemplateRef);
  get templateRef(): TemplateRef<any> { return this.portalTemplate(); }

  constructor() {
    this.setPositionClasses();
    this.setCurrentStyles();
  }

  ngOnDestroy() {
    this._emitCloseEvent();
    this.close.complete();
  }


  /** Handle a keyboard event from the popover, delegating to the appropriate action. */
  _handleKeydown(event: KeyboardEvent) {
    switch (event.keyCode) {
      case ESCAPE:
        this._emitCloseEvent();
        return;
    }
  }

  /**
   * This emits a close event to which the trigger is subscribed. When emitted, the
   * trigger will close the popover.
   */
  _emitCloseEvent(): void {
    this.close.emit();
  }

  /** Close popover on click if closeOnClick is true */
  onClick() {
    if (this.closeOnClick) {
      this._emitCloseEvent();
    }
  }

  /**
   * TODO: Refactor when @angular/cdk includes feature I mentioned on github see link below.
   * https://github.com/angular/material2/pull/5493#issuecomment-313085323
   */
  /** Disables close of popover when leaving trigger element and mouse over the popover */
  onMouseOver() {
    if (this.triggerEvent === 'hover') {
      this.closeDisabled = true;
    }
  }
  /** Enables close of popover when mouse leaving popover element */
  onMouseLeave() {
    if (this.triggerEvent === 'hover') {
      this.closeDisabled = false;
      this._emitCloseEvent();
    }
  }

  /** Refreshes the rendered overlay when a panel setting changes. */
  setCurrentStyles(): void {
    this._changeDetectorRef.markForCheck();
    this.activeArrow?.refresh();
  }

  /**
   * It's necessary to set position-based classes to ensure the popover panel animation
   * folds out from the correct direction.
   */
  setPositionClasses(posX = this.positionX, posY = this.positionY): void {
    this._classList['ng-ar-popover-before'] = posX === 'before';
    this._classList['ng-ar-popover-after'] = posX === 'after';
    this._classList['ng-ar-popover-above'] = posY === 'above';
    this._classList['ng-ar-popover-below'] = posY === 'below';
    this._changeDetectorRef.markForCheck();
  }
}
