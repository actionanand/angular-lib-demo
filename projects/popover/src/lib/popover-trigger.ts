import { AfterViewInit, Directive, ElementRef, input, linkedSignal, output, OnChanges, SimpleChanges, OnDestroy, ViewContainerRef, ChangeDetectorRef, signal, EmbeddedViewRef, booleanAttribute, inject } from "@angular/core";

import { isFakeMousedownFromScreenReader } from "@angular/cdk/a11y";
import { Direction, Directionality } from "@angular/cdk/bidi";
import {
  Overlay,
  OverlayRef,
  OverlayConfig,
  HorizontalConnectionPos,
  VerticalConnectionPos,
  FlexibleConnectedPositionStrategy,
  ScrollStrategy,
} from "@angular/cdk/overlay";
import { TemplatePortal } from "@angular/cdk/portal";

import { Subscription, Subject } from "rxjs";

import { ArPopoverPanel, ArTarget } from "./popover-interfaces";
import { getPopoverArrowEdge } from "./popover-arrow";
import {
  ArPopoverPositionX,
  ArPopoverPositionY,
  ArPopoverTriggerEvent,
  ArPopoverScrollStrategy,
} from "./popover-types";
import { throwArPopoverMissingError } from "./popover-errors";
import { takeUntil } from "rxjs/operators";

const activeTriggers = new WeakMap<ArPopoverPanel, ArPopoverTrigger>();

function optionalBoolean(value: unknown): boolean | undefined {
  return value == null ? undefined : booleanAttribute(value);
}

/**
 * This directive is intended to be used in conjunction with an ng-ar-popover tag. It is
 * responsible for toggling the display of the provided popover instance.
 */

@Directive({
    selector: "[arPopoverTriggerFor]",
    exportAs: "arPopoverTrigger",
    host: {
      "[attr.aria-haspopup]": "ariaHaspopup",
      "[attr.aria-expanded]": "ariaExpanded",
      "(click)": "onClick($event)",
      "(mouseenter)": "onMouseEnter($event)",
      "(mouseleave)": "onMouseLeave($event)",
      "(mousedown)": "_handleMousedown($event)",
    },

})
export class ArPopoverTrigger implements AfterViewInit, OnChanges, OnDestroy {
  private _overlay = inject(Overlay);
  _elementRef = inject(ElementRef);
  private _viewContainerRef = inject(ViewContainerRef);
  private _dir = inject(Directionality, { optional: true });
  private _changeDetectorRef = inject(ChangeDetectorRef);

  // tslint:disable-line:directive-class-suffix

  ariaHaspopup = "dialog";
  get ariaExpanded(): boolean { return this.popoverOpen; }

  popoverOpened = new Subject<void>();
  popoverClosed = new Subject<void>();

  private _portal!: TemplatePortal<any>;
  private _view?: EmbeddedViewRef<unknown>;
  private _refreshQueued = false;
  private _overlayRef: OverlayRef | null = null;
  private readonly _popoverOpen = signal(false);
  private _halt = false;
  private _backdropSubscription?: Subscription;
  private _positionSubscription?: Subscription;
  private _detachmentsSubscription?: Subscription;

  private _mouseoverTimer: ReturnType<typeof setTimeout> | null = null;
  private _mouseleaveTimer: ReturnType<typeof setTimeout> | null = null;

  // tracking input type is necessary so it's possible to only auto-focus
  // the first item of the list when the popover is opened via the keyboard
  private _openedByMouse = false;

  private _onDestroy = new Subject<void>();

  /** References the popover instance that the trigger is associated with. */
  readonly popoverInput = input<ArPopoverPanel>(undefined, { alias: "arPopoverTriggerFor" });
  popover!: ArPopoverPanel;

  /** References the popover target instance that the trigger is associated with. */
  readonly targetElementInput = input<ArTarget>(undefined, { alias: "arPopoverTargetAt" });
  private readonly targetElementState = linkedSignal(() => this.targetElementInput());
  get targetElement(): ArTarget | undefined { return this.targetElementState(); }
  set targetElement(value: ArTarget | undefined) { this.targetElementState.set(value); }

  /** Position of the popover in the X axis */
  readonly positionXInput = input<ArPopoverPositionX>(undefined, { alias: "arPopoverPositionX" });
  private readonly positionXState = linkedSignal(() => this.positionXInput());
  get positionX(): ArPopoverPositionX | undefined { return this.positionXState(); }
  set positionX(value: ArPopoverPositionX | undefined) { this.positionXState.set(value); }

  /** Position of the popover in the Y axis */
  readonly positionYInput = input<ArPopoverPositionY>(undefined, { alias: "arPopoverPositionY" });
  private readonly positionYState = linkedSignal(() => this.positionYInput());
  get positionY(): ArPopoverPositionY | undefined { return this.positionYState(); }
  set positionY(value: ArPopoverPositionY | undefined) { this.positionYState.set(value); }

  /** Popover trigger event */
  readonly triggerEventInput = input<ArPopoverTriggerEvent>(undefined, { alias: "arPopoverTriggerOn" });
  private readonly triggerEventState = linkedSignal(() => this.triggerEventInput());
  get triggerEvent(): ArPopoverTriggerEvent | undefined { return this.triggerEventState(); }
  set triggerEvent(value: ArPopoverTriggerEvent | undefined) { this.triggerEventState.set(value); }

  /** Popover delay */
  readonly enterDelayInput = input<number>(undefined, { alias: "arPopoverEnterDelay" });
  private readonly enterDelayState = linkedSignal(() => this.enterDelayInput());
  get enterDelay(): number | undefined { return this.enterDelayState(); }
  set enterDelay(value: number | undefined) { this.enterDelayState.set(value); }

  /** Popover delay */
  readonly leaveDelayInput = input<number>(undefined, { alias: "arPopoverLeaveDelay" });
  private readonly leaveDelayState = linkedSignal(() => this.leaveDelayInput());
  get leaveDelay(): number | undefined { return this.leaveDelayState(); }
  set leaveDelay(value: number | undefined) { this.leaveDelayState.set(value); }

  /** Popover overlap trigger */
  readonly overlapTriggerInput = input<boolean>(undefined, { alias: "arPopoverOverlapTrigger" });
  private readonly overlapTriggerState = linkedSignal(() => this.overlapTriggerInput());
  get overlapTrigger(): boolean | undefined { return this.overlapTriggerState(); }
  set overlapTrigger(value: boolean | undefined) { this.overlapTriggerState.set(value); }

  /** Popover target offset x */
  readonly targetOffsetXInput = input<number>(undefined, { alias: "arPopoverOffsetX" });
  private readonly targetOffsetXState = linkedSignal(() => this.targetOffsetXInput());
  get targetOffsetX(): number | undefined { return this.targetOffsetXState(); }
  set targetOffsetX(value: number | undefined) { this.targetOffsetXState.set(value); }

  /** Popover target offset y */
  readonly targetOffsetYInput = input<number>(undefined, { alias: "arPopoverOffsetY" });
  private readonly targetOffsetYState = linkedSignal(() => this.targetOffsetYInput());
  get targetOffsetY(): number | undefined { return this.targetOffsetYState(); }
  set targetOffsetY(value: number | undefined) { this.targetOffsetYState.set(value); }

  /** Overrides the panel's arrow visibility for this trigger. */
  readonly showArrowInput = input(undefined, { alias: "arPopoverShowArrow", transform: optionalBoolean });
  private readonly showArrowState = linkedSignal(() => this.showArrowInput());
  get showArrow(): boolean | undefined { return this.showArrowState(); }
  set showArrow(value: boolean | undefined) {
    this.showArrowState.set(value);
    if (this.popover && activeTriggers.get(this.popover) === this) this._applyArrowConfig();
  }

  /** Popover arrow offset x */
  readonly arrowOffsetXInput = input<number>(undefined, { alias: "arPopoverArrowOffsetX" });
  private readonly arrowOffsetXState = linkedSignal(() => this.arrowOffsetXInput());
  get arrowOffsetX(): number | undefined { return this.arrowOffsetXState(); }
  set arrowOffsetX(value: number | undefined) { this.arrowOffsetXState.set(value); }

  /** Popover arrow width */
  readonly arrowWidthInput = input<number>(undefined, { alias: "arPopoverArrowWidth" });
  private readonly arrowWidthState = linkedSignal(() => this.arrowWidthInput());
  get arrowWidth(): number | undefined { return this.arrowWidthState(); }
  set arrowWidth(value: number | undefined) { this.arrowWidthState.set(value); }

  /** Popover arrow color */
  readonly arrowColorInput = input<string>(undefined, { alias: "arPopoverArrowColor" });
  private readonly arrowColorState = linkedSignal(() => this.arrowColorInput());
  get arrowColor(): string | undefined { return this.arrowColorState(); }
  set arrowColor(value: string | undefined) { this.arrowColorState.set(value); }

  /** Popover container close on click */
  readonly closeOnClickInput = input<boolean>(undefined, { alias: "arPopoverCloseOnClick" });
  private readonly closeOnClickState = linkedSignal(() => this.closeOnClickInput());
  get closeOnClick(): boolean | undefined { return this.closeOnClickState(); }
  set closeOnClick(value: boolean | undefined) { this.closeOnClickState.set(value); }

  /** Popover backdrop close on click */
  readonly backdropCloseOnClickInput = input(true, { alias: "arPopoverBackdropCloseOnClick" });
  backdropCloseOnClick = true;

  /** Event emitted when the associated popover is opened. */
  readonly opened = output<void>();

  /** Event emitted when the associated popover is closed. */
  readonly closed = output<void>();

  ngAfterViewInit() {
    this._checkPopover();
    this._setCurrentConfig();
    (this.popover._closeNotifications ?? this.popover.close)
      .pipe(takeUntil(this._onDestroy)).subscribe(() => this.closePopover());
  }

  ngOnChanges(changes?: SimpleChanges): void {
    if (changes?.['popoverInput']) {
      const panel = this.popoverInput();
      if (panel) this.popover = panel;
    }
    if (changes?.['backdropCloseOnClickInput']) this.backdropCloseOnClick = this.backdropCloseOnClickInput();
    if (activeTriggers.get(this.popover) === this) this._applyArrowConfig();
  }

  ngOnDestroy() {
    this.destroyPopover();
  }

  private _setCurrentConfig() {
    if (this.positionX === "before" || this.positionX === "after") {
      this.popover.positionX = this.positionX;
    }

    if (this.positionY === "above" || this.positionY === "below") {
      this.popover.positionY = this.positionY;
    }

    if (this.triggerEvent) {
      this.popover.triggerEvent = this.triggerEvent;
    }

    if (this.enterDelay !== undefined) {
      this.popover.enterDelay = this.enterDelay;
    }

    if (this.leaveDelay !== undefined) {
      this.popover.leaveDelay = this.leaveDelay;
    }

    if (this.overlapTrigger === true || this.overlapTrigger === false) {
      this.popover.overlapTrigger = this.overlapTrigger;
    }

    if (this.targetOffsetX !== undefined) {
      this.popover.targetOffsetX = this.targetOffsetX;
    }

    if (this.targetOffsetY !== undefined) {
      this.popover.targetOffsetY = this.targetOffsetY;
    }


    if (!this.popover._setActiveArrow) {
      this.popover.arrowOffsetX = this.arrowOffsetX ?? this.popover.arrowOffsetX;
      this.popover.arrowWidth = this.arrowWidth ?? this.popover.arrowWidth;
    }

    if (this.closeOnClick === true || this.closeOnClick === false) {
      this.popover.closeOnClick = this.closeOnClick;
    }

    this.popover.setCurrentStyles();
  }

  /** Whether the popover is open. */
  get popoverOpen(): boolean {
    return this._popoverOpen();
  }

  onClick(event: MouseEvent): void {
    if (this.popover.triggerEvent === "click") {
      this.togglePopover();
    }
  }

  onMouseEnter(event: MouseEvent): void {
    this._halt = false;
    if (this._mouseleaveTimer !== null) {
      clearTimeout(this._mouseleaveTimer);
      this._mouseleaveTimer = null;
    }
    if (this.popover.triggerEvent === "hover") {
      this._mouseoverTimer = setTimeout(() => {
        this.openPopover();
      }, this.popover.enterDelay);
    }
  }

  onMouseLeave(event: MouseEvent): void {
    if (this.popover.triggerEvent === "hover") {
      if (this._mouseoverTimer) {
        clearTimeout(this._mouseoverTimer);
        this._mouseoverTimer = null;
      }
      if (this._popoverOpen()) {
        this._mouseleaveTimer = setTimeout(() => {
          this._mouseleaveTimer = null;
          if (!this.popover.closeDisabled) {
            this.closePopover();
          }
        }, this.popover.leaveDelay);
      } else {
        this._halt = true;
      }
    }
  }

  /** Toggles the popover between the open and closed states. */
  togglePopover(): void {
    return this._popoverOpen() ? this.closePopover() : this.openPopover();
  }

  /** Opens the popover. */
  openPopover(): void {
    if (!this._popoverOpen() && !this._halt) {
      activeTriggers.get(this.popover)?._overlayRef?.detach();
      activeTriggers.set(this.popover, this);
      this._applyArrowConfig();
      this.popover._setResolvedArrow?.(
        this.popover.positionY === "above" ? "bottom" : "top",
        this.popover.positionX === "before" ? "end" : "start"
      );
      this.popover.setPositionClasses(this.popover.positionX, this.popover.positionY);
      try {
        this._view = this._createOverlay().attach(this._portal);
      } catch (error) {
        this._overlayRef?.detach();
        this._setPopoverClosed();
        throw error;
      }

      this._subscribeToBackdrop();
      this._subscribeToDetachments();

      this._initPopover();
    }
  }

  private _applyArrowConfig(): void {
    if (!this.popover._setActiveArrow) {
      if (this.arrowColor) this.popover.arrowColor = this.arrowColor;
      this.popover.setCurrentStyles();
      return;
    }
    this.popover._setActiveArrow({
      show: this.showArrow,
      width: this.arrowWidth,
      offset: this.arrowOffsetX,
      color: this.arrowColor,
      refresh: () => this._refreshPosition(),
    });
  }

  private _refreshPosition(): void {
    if (this._refreshQueued) return;
    this._refreshQueued = true;
    queueMicrotask(() => {
      this._refreshQueued = false;
      if (!this._view || this._view.destroyed) return;
      this._view.detectChanges();
      this._overlayRef?.updatePosition();
    });
  }

  /** Closes the popover. */
  closePopover(): void {
    if (this._overlayRef?.hasAttached()) {
      this._overlayRef.detach();
      this._resetPopover();
    }
  }

  /** Removes the popover from the DOM. */
  destroyPopover(): void {
    if (this._mouseleaveTimer !== null) {
      clearTimeout(this._mouseleaveTimer);
      this._mouseleaveTimer = null;
    }
    if (this._mouseoverTimer) {
      clearTimeout(this._mouseoverTimer);
      this._mouseoverTimer = null;
    }
    if (this._overlayRef) {
      this._overlayRef.dispose();
      this._overlayRef = null;
      this._cleanUpSubscriptions();
    }

    this._setPopoverClosed();
    this._onDestroy.next();
    this._onDestroy.complete();
  }

  /** Focuses the popover trigger. */
  focus() {
    this._elementRef.nativeElement.focus();
  }

  /** The text direction of the containing app. */
  get dir(): Direction {
    return this._dir && this._dir.value === "rtl" ? "rtl" : "ltr";
  }

  /**
   * This method ensures that the popover closes when the overlay backdrop is clicked.
   * We do not use first() here because doing so would not catch clicks from within
   * the popover, and it would fail to unsubscribe properly. Instead, we unsubscribe
   * explicitly when the popover is closed or destroyed.
   */
  private _subscribeToBackdrop(): void {
    if (this._overlayRef) {
      /** Only subscribe to backdrop if trigger event is click */
      if (this.popover.triggerEvent === "click" && this.backdropCloseOnClick === true) {
        this._overlayRef
          .backdropClick()
          .pipe(takeUntil(this.popoverClosed), takeUntil(this._onDestroy))
          .subscribe(() => {
            this.popover._emitCloseEvent();
          });
      }
    }
  }

  private _subscribeToDetachments(): void {
    if (this._overlayRef) {
      this._overlayRef
        .detachments()
        .pipe(takeUntil(this.popoverClosed), takeUntil(this._onDestroy))
        .subscribe(() => {
          this._setPopoverClosed();
        });
    }
  }

  /**
   * This method sets the popover state to open and focuses the first item if
   * the popover was opened via the keyboard.
   */
  private _initPopover(): void {
    this._setPopoverOpened();
  }

  /**
   * This method resets the popover when it's closed, most importantly restoring
   * focus to the popover trigger if the popover was opened via the keyboard.
   */
  private _resetPopover(): void {
    this._setPopoverClosed();

    // Focus only needs to be reset to the host element if the popover was opened
    // by the keyboard and manually shifted to the first popover item.
    if (!this._openedByMouse) {
      this.focus();
    }
    this._openedByMouse = false;
  }

  /** set state rather than toggle to support triggers sharing a popover */
  private _setPopoverOpened(): void {
    if (!this._popoverOpen()) {
      this._popoverOpen.set(true);

      this.popoverOpened.next();
      this.opened.emit();
    }
  }

  /** set state rather than toggle to support triggers sharing a popover */
  private _setPopoverClosed(): void {
    this._view = undefined;
    if (activeTriggers.get(this.popover) === this) {
      activeTriggers.delete(this.popover);
      this.popover._setActiveArrow?.();
    }
    if (this._popoverOpen()) {
      this._popoverOpen.set(false);

      this.popoverClosed.next();
      this.closed.emit();
    }
  }

  /**
   *  This method checks that a valid instance of ArPopover has been passed into
   *  arPopoverTriggerFor. If not, an exception is thrown.
   */
  private _checkPopover() {
    if (!this.popover) {
      throwArPopoverMissingError();
    }
  }

  /**
   *  This method creates the overlay from the provided popover's template and saves its
   *  OverlayRef so that it can be attached to the DOM when openPopover is called.
   */
  private _createOverlay(): OverlayRef {
    if (!this._overlayRef) {
      this._portal = new TemplatePortal(
        this.popover.templateRef,
        this._viewContainerRef
      );
      const config = this._getOverlayConfig();
      this._subscribeToPositions(
        config.positionStrategy as FlexibleConnectedPositionStrategy
      );
      this._overlayRef = this._overlay.create(config);
    }

    return this._overlayRef;
  }

  /**
   * This method builds the configuration object needed to create the overlay, the OverlayConfig.
   * @returns OverlayConfig
   */
  private _getOverlayConfig(): OverlayConfig {
    const overlayState = new OverlayConfig();
    overlayState.positionStrategy = this._getPosition();

    /** Display overlay backdrop if trigger event is click */
    if (this.popover.triggerEvent === "click") {
      overlayState.hasBackdrop = true;
      overlayState.backdropClass = "cdk-overlay-transparent-backdrop";
    }

    overlayState.direction = this.dir;
    overlayState.scrollStrategy = this._getOverlayScrollStrategy(
      this.popover.scrollStrategy
    );

    return overlayState;
  }

  /**
   * This method returns the scroll strategy used by the cdk/overlay.
   */
  private _getOverlayScrollStrategy(
    strategy: ArPopoverScrollStrategy
  ): ScrollStrategy {
    switch (strategy) {
      case "noop":
        return this._overlay.scrollStrategies.noop();
      case "close":
        return this._overlay.scrollStrategies.close();
      case "block":
        return this._overlay.scrollStrategies.block();
      case "reposition":
      default:
        return this._overlay.scrollStrategies.reposition();
    }
  }

  /**
   * Listens to changes in the position of the overlay and sets the correct classes
   * on the popover based on the new position. This ensures the animation origin is always
   * correct, even if a fallback position is used for the overlay.
   */
  private _subscribeToPositions(
    position: FlexibleConnectedPositionStrategy
  ): void {
    this._positionSubscription = position.positionChanges.subscribe(
      (change) => {
        const pair = change.connectionPair;
        const x: ArPopoverPositionX = pair.overlayX === "end" ? "before" : "after";
        const y: ArPopoverPositionY = pair.overlayY === "bottom" ? "above" : "below";
        this.popover.setPositionClasses(x, y);
        this.popover._setResolvedArrow?.(getPopoverArrowEdge(pair, this.dir === "rtl"), pair.overlayX === "end" ? "end" : "start");
        this._changeDetectorRef.markForCheck();
      }
    );
  }

  /**
   * This method builds the position strategy for the overlay, so the popover is properly connected
   * to the trigger.
   * @returns ConnectedPositionStrategy
   */
  private _getPosition(): FlexibleConnectedPositionStrategy {
    const [originX, originFallbackX]: HorizontalConnectionPos[] =
      this.popover.positionX === "before" ? ["end", "start"] : ["start", "end"];

    const [overlayY, overlayFallbackY]: VerticalConnectionPos[] =
      this.popover.positionY === "above"
        ? ["bottom", "top"]
        : ["top", "bottom"];

    // let originY = overlayY;
    // let fallbackOriginY = overlayFallbackY;

    let originY = overlayY;
    let originFallbackY = overlayFallbackY;

    const overlayX = originX;
    const overlayFallbackX = originFallbackX;

    // let [originY, originFallbackY] = [overlayY, overlayFallbackY];
    // let [overlayX, overlayFallbackX] = [originX, originFallbackX];

    /** Reverse overlayY and fallbackOverlayY when overlapTrigger is false */
    if (!this.popover.overlapTrigger) {
      originY = overlayY === "top" ? "bottom" : "top";
      originFallbackY = overlayFallbackY === "top" ? "bottom" : "top";
    }

    let offsetX = 0;
    let offsetY = 0;

    if (
      this.popover.targetOffsetX &&
      !isNaN(Number(this.popover.targetOffsetX))
    ) {
      offsetX = Number(this.popover.targetOffsetX);
      // offsetX = -16;
    }

    if (
      this.popover.targetOffsetY &&
      !isNaN(Number(this.popover.targetOffsetY))
    ) {
      offsetY = Number(this.popover.targetOffsetY);
      // offsetY = -10;
    }

    /**
     * For overriding position element, when arPopoverTargetAt has a valid element reference.
     * Useful for sticking popover to parent element and offsetting arrow to trigger element.
     * If undefined defaults to the trigger element reference.
     */
    let element = this._elementRef;
    if (typeof this.targetElement !== "undefined") {
      this.popover.containerPositioning = true;
      element = this.targetElement._elementRef;
    }

    return this._overlay
      .position()
      .flexibleConnectedTo(element)
      .withPositions([
        {
          originX,
          originY,
          overlayX,
          overlayY,
          offsetY,
        },
        {
          originX: originFallbackX,
          originY,
          overlayX: overlayFallbackX,
          overlayY,
          offsetY,
        },
        {
          originX,
          originY: originFallbackY,
          overlayX,
          overlayY: overlayFallbackY,
          offsetY: -offsetY,
        },
        {
          originX: originFallbackX,
          originY: originFallbackY,
          overlayX: overlayFallbackX,
          overlayY: overlayFallbackY,
          offsetY: -offsetY,
        },
      ])
      .withDefaultOffsetX(offsetX)
      .withDefaultOffsetY(offsetY);
  }

  private _cleanUpSubscriptions(): void {
    if (this._backdropSubscription) {
      this._backdropSubscription.unsubscribe();
    }
    if (this._positionSubscription) {
      this._positionSubscription.unsubscribe();
    }
    if (this._detachmentsSubscription) {
      this._detachmentsSubscription.unsubscribe();
    }
  }

  _handleMousedown(
    event: MouseEvent
  ): void {
    if (event && !isFakeMousedownFromScreenReader(event)) {
      this._openedByMouse = true;
    }
  }
}
