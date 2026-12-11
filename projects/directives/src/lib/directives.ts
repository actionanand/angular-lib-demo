import { AfterViewInit, Directive, ElementRef, EventEmitter, HostListener, Input, OnChanges, OnDestroy, Output, Renderer2, SimpleChanges, signal } from '@angular/core';

@Directive({ standalone: true, selector: '[arClickOutside]' })
export class ArClickOutsideDirective {
  @Input() arClickOutsideEnabled = true;
  @Output() arClickOutside = new EventEmitter<MouseEvent>();
  constructor(private host: ElementRef<HTMLElement>) {}
  @HostListener('document:click', ['$event'])
  handle(event: MouseEvent): void {
    if (this.arClickOutsideEnabled && !event.composedPath().includes(this.host.nativeElement)) {
      this.arClickOutside.emit(event);
    }
  }
}

@Directive({ standalone: true, selector: '[arAutofocus]' })
export class ArAutofocusDirective implements AfterViewInit, OnChanges, OnDestroy {
  @Input() arAutofocus = true;
  @Input() arAutofocusDelay = 0;
  private ready = false;
  private timer?: ReturnType<typeof setTimeout>;
  constructor(private host: ElementRef<HTMLElement>) {}
  ngAfterViewInit(): void { this.ready = true; this.schedule(); }
  ngOnChanges(): void { if (this.ready) this.schedule(); }
  private schedule(): void {
    clearTimeout(this.timer);
    if (this.arAutofocus) this.timer = setTimeout(() => this.host.nativeElement.focus(), Math.max(0, this.arAutofocusDelay));
  }
  ngOnDestroy(): void { clearTimeout(this.timer); }
}

@Directive({ standalone: true, selector: '[arAncestorClass]' })
export class ArAncestorClassDirective implements AfterViewInit, OnChanges, OnDestroy {
  @Input() arAncestorClass = '';
  @Input() arAncestorSelector = '';
  private target: Element | null = null;
  private added: string[] = [];
  private ready = false;
  constructor(private host: ElementRef<HTMLElement>, private renderer: Renderer2) {}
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
    if (!parent || !this.arAncestorSelector) return;
    try { this.target = parent.closest(this.arAncestorSelector); } catch { return; }
    if (!this.target) return;
    const target = this.target;
    this.added = this.arAncestorClass.trim().split(/\s+/).filter(name => name && !target.classList.contains(name));
    this.added.forEach(name => this.renderer.addClass(target, name));
  }
  ngOnDestroy(): void { this.cleanup(); }
}

export interface ArPointerPosition {
  x: number; y: number; localX: number; localY: number; pointerType: string;
}

@Directive({ standalone: true, selector: '[arPointerTracker]', exportAs: 'arPointerTracker' })
export class ArPointerTrackerDirective {
  private readonly positionState = signal<ArPointerPosition>({ x: 0, y: 0, localX: 0, localY: 0, pointerType: 'mouse' });
  get position(): ArPointerPosition { return this.positionState(); }
  set position(value: ArPointerPosition) { this.positionState.set(value); }
  @Output() arPointerMove = new EventEmitter<ArPointerPosition>();
  constructor(private host: ElementRef<HTMLElement>) {}
  @HostListener('pointermove', ['$event'])
  move(event: PointerEvent): void {
    const rect = this.host.nativeElement.getBoundingClientRect();
    this.position = { x: event.clientX, y: event.clientY, localX: event.clientX - rect.left, localY: event.clientY - rect.top, pointerType: event.pointerType };
    this.arPointerMove.emit(this.position);
  }
}
