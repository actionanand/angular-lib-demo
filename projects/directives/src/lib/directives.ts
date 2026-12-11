import { AfterViewInit, DestroyRef, Directive, ElementRef, OnChanges, OnDestroy, Renderer2, SimpleChanges, signal, input, output, inject } from '@angular/core';

@Directive({ selector: '[arClickOutside]', host: { '(document:click)': 'handle($event)' } })
export class ArClickOutsideDirective {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly arClickOutsideEnabled = input(true);
  readonly arClickOutside = output<MouseEvent>();
  handle(event: MouseEvent): void {
    if (this.arClickOutsideEnabled() && !event.composedPath().includes(this.host.nativeElement)) {
      this.arClickOutside.emit(event);
    }
  }
}

@Directive({ selector: '[arAutofocus]' })
export class ArAutofocusDirective implements AfterViewInit, OnChanges {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly arAutofocus = input(true);
  readonly arAutofocusDelay = input(0);
  private ready = false;
  private timer?: ReturnType<typeof setTimeout>;
  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }
  ngAfterViewInit(): void { this.ready = true; this.schedule(); }
  ngOnChanges(): void { if (this.ready) this.schedule(); }
  private schedule(): void {
    clearTimeout(this.timer);
    if (this.arAutofocus()) this.timer = setTimeout(() => this.host.nativeElement.focus(), Math.max(0, this.arAutofocusDelay()));
  }
}

@Directive({ selector: '[arAncestorClass]' })
export class ArAncestorClassDirective implements AfterViewInit, OnChanges, OnDestroy {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly renderer = inject(Renderer2);

  readonly arAncestorClass = input('');
  readonly arAncestorSelector = input('');
  private target: Element | null = null;
  private added: string[] = [];
  private ready = false;
  ngAfterViewInit(): void { this.ready = true; this.apply(); }
  ngOnChanges(_changes: SimpleChanges): void { if (this.ready) this.apply(); }
  private cleanup(): void {
    if (this.target) this.added.forEach(name => this.renderer.removeClass(this.target, name));
    this.target = null;
    this.added = [];
  }
  private apply(): void {
    this.cleanup();
    const parent = this.host.nativeElement.parentElement;
    const arAncestorSelector = this.arAncestorSelector();
    if (!parent || !arAncestorSelector) return;
    try { this.target = parent.closest(arAncestorSelector); } catch { return; }
    if (!this.target) return;
    const target = this.target;
    this.added = this.arAncestorClass().trim().split(/\s+/).filter(name => name && !target.classList.contains(name));
    this.added.forEach(name => this.renderer.addClass(target, name));
  }
  ngOnDestroy(): void { this.cleanup(); }
}

export interface ArPointerPosition {
  x: number; y: number; localX: number; localY: number; pointerType: string;
}

@Directive({
  selector: '[arPointerTracker]',
  exportAs: 'arPointerTracker',
  host: { '(pointermove)': 'move($event)' },
})
export class ArPointerTrackerDirective {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  private readonly positionState = signal<ArPointerPosition>({ x: 0, y: 0, localX: 0, localY: 0, pointerType: 'mouse' });
  get position(): ArPointerPosition { return this.positionState(); }
  set position(value: ArPointerPosition) { this.positionState.set(value); }
  readonly arPointerMove = output<ArPointerPosition>();
  move(event: PointerEvent): void {
    const rect = this.host.nativeElement.getBoundingClientRect();
    this.position = { x: event.clientX, y: event.clientY, localX: event.clientX - rect.left, localY: event.clientY - rect.top, pointerType: event.pointerType };
    this.arPointerMove.emit(this.position);
  }
}
