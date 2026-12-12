import {
  ChangeDetectorRef, Component, DoCheck, ElementRef, inject, input, linkedSignal,
  KeyValueChangeRecord, KeyValueChanges, KeyValueDiffer, KeyValueDiffers,
  OnChanges, OnDestroy, OnInit, Renderer2, SimpleChanges
} from '@angular/core';

import { Subscription } from 'rxjs';

import { SvgIconRegistryService } from '../services/svg-icon-registry/svg-icon-registry.service';


class SvgIconHelper {
	svg!: SVGElement;
	icnSub!: Subscription;
	differ?: KeyValueDiffer<string, unknown>;
	loaded = false;
}

@Component({
    selector: 'ng-ar-svg-icon',
    template: '<ng-content></ng-content>'
})
export class SvgIconComponent implements OnInit, OnDestroy, OnChanges, DoCheck {

	readonly src = input<string>();

	readonly name = input<string>();

	readonly stretch = input(false);

	readonly applyClass = input(false);

	readonly svgClass = input<any>();
	// tslint:disable-next-line:no-input-rename

	readonly klass = input<any>(undefined, { alias: 'class' });

	readonly viewBox = input<string>();

	readonly svgAriaLabel = input<string>();

	// Adapted from ngStyle (see:  angular/packages/common/src/directives/ng_style.ts)
  readonly svgStyleInput = input<object | null>(null, { alias: 'svgStyle' });
  private readonly styleState = linkedSignal(() => this.svgStyleInput());

	set svgStyle(values: {[klass: string]: any }|null) {
		this.styleState.set(values);
		this.cdr.markForCheck();
	}

  private helper = new SvgIconHelper();

	private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
	private readonly differs = inject(KeyValueDiffers);
	private readonly renderer = inject(Renderer2);
	private readonly iconReg = inject(SvgIconRegistryService);
	private readonly cdr = inject(ChangeDetectorRef);

	ngOnInit() {
		this.init();
	}

	ngOnDestroy() {
		this.destroy();
	}

	ngOnChanges(changeRecord: SimpleChanges) {
		const elemSvg = this.element.nativeElement.querySelector('svg');

		if (changeRecord['src'] || changeRecord['name']) {
			if (this.helper.loaded) {
				this.destroy();
			}
			this.init();
		}
		if (changeRecord['stretch']) {
			this.stylize();
		}

		if (changeRecord['applyClass']) {
			if (this.applyClass()) {
				this.setClass(elemSvg, null, this.klass());
			} else {
				this.setClass(elemSvg, this.klass(), null);
			}
		}

		if (changeRecord['svgClass']) {
			this.setClass(elemSvg, changeRecord['svgClass'].previousValue, changeRecord['svgClass'].currentValue);
		}

		if (changeRecord['klass']) {
			const elem = this.element.nativeElement;
			this.setClass(elem, changeRecord['klass'].previousValue, changeRecord['klass'].currentValue);

			if (this.applyClass()) {
				this.setClass(elemSvg, changeRecord['klass'].previousValue, changeRecord['klass'].currentValue);
			} else {
				this.setClass(elemSvg, changeRecord['klass'].previousValue, null);
			}
		}

		if (changeRecord['viewBox']) {
			if (this.helper.loaded) {
				this.destroy();
			}
			this.init();
		}

		if (changeRecord['svgAriaLabel']) {
			this.doAria(changeRecord['svgAriaLabel'].currentValue);
		}
	}

	ngDoCheck() {
		const style = this.styleState();
		if (style && !this.helper.differ) this.helper.differ = this.differs.find(style).create();
		if (this.helper.svg && this.helper.differ) {
			const changes = style instanceof Map ? this.helper.differ.diff(style) : this.helper.differ.diff({ ...style });
			if (changes) {
				this.applyChanges(changes);
			}
		}
	}

	private init() {
		const name = this.name();
		const src = this.src();
		if (name) {
			const svgObs = this.iconReg.getSvgByName(name);
			if (svgObs) {
				this.helper.icnSub = svgObs.subscribe(svg => this.initSvg(svg));
			}
		} else if (src) {
			const svgObs = this.iconReg.loadSvg(src);
			if (svgObs) {
				this.helper.icnSub = svgObs.subscribe(svg => this.initSvg(svg));
			}
		} else {
			const elem = this.element.nativeElement;
			elem.innerHTML = '';
			this.cdr.markForCheck();
		}
	}

	private initSvg(svg: SVGElement|undefined): void {
		if (!this.helper.loaded && svg) {
			this.setSvg(svg);
			this.resetDiffer();
		}
	}

	private destroy() {
		if (this.helper.icnSub) {
			this.helper.icnSub.unsubscribe();
		}
		this.helper = new SvgIconHelper();
	}

	private resetDiffer() {
		if (this.styleState() && !this.helper.differ) {
			this.helper.differ = this.differs.find(this.styleState()).create();
		}
	}

	private setSvg(svg: SVGElement) {
		if (!this.helper.loaded && svg) {
			this.helper.svg = svg;
			const icon = svg.cloneNode(true) as SVGElement;
			const elem = this.element.nativeElement;

			elem.innerHTML = '';
			this.renderer.appendChild(elem, icon);
			this.helper.loaded = true;

			this.copyNgContentAttribute(elem, icon);

			if (this.klass() && this.applyClass()) {
				this.setClass(elem.querySelector('svg'), null, this.klass());
			}

			if (this.svgClass()) {
				this.setClass(elem.querySelector('svg'), null, this.svgClass());
			}

			if (this.viewBox()) {
				if (this.viewBox() === 'auto') {
					// Attempt to convert height & width to a viewBox.
					const w = icon.getAttribute('width');
					const h = icon.getAttribute('height');
					if (h && w) {
						const vb = `0 0 ${w} ${h}`;
						this.renderer.setAttribute(icon, 'viewBox', vb);
						this.renderer.removeAttribute(icon, 'width');
						this.renderer.removeAttribute(icon, 'height');
					}
				} else if (this.viewBox() !== '') {
					this.renderer.setAttribute(icon, 'viewBox', this.viewBox() ?? '');
					this.renderer.removeAttribute(icon, 'width');
					this.renderer.removeAttribute(icon, 'height');
				}
			}

			this.stylize();

			// If there is not a svgAriaLabel and the SVG has an arial-label, then do not override
			// the SVG's aria-label.
			if (!(this.svgAriaLabel() === undefined && elem.querySelector('svg')?.hasAttribute('aria-label'))) {
				this.doAria(this.svgAriaLabel() || '');
			}

			this.cdr.markForCheck();
		}
	}

	private copyNgContentAttribute(hostElem: any, icon: SVGElement) {
		const attributes = hostElem.attributes as NamedNodeMap;
		const len = attributes.length;
		for (let i = 0; i < len; i += 1) {
			const attribute = attributes.item(i);
			if (attribute && attribute.name.startsWith('_ngcontent')) {
				this.setNgContentAttribute(icon, attribute.name);
				break;
			}
		}
	}

	private setNgContentAttribute(parent: Node, attributeName: string) {
		this.renderer.setAttribute(parent, attributeName, '');
		const len = parent.childNodes.length;
		for (let i = 0; i < len; i += 1) {
			const child = parent.childNodes[i];
			if (child instanceof Element) {
				this.setNgContentAttribute(child, attributeName);
			}
		}
	}

	private stylize() {
		if (this.helper.svg) {
			const svg = this.element.nativeElement.querySelector('svg');

			if (this.stretch() === true) {
				this.renderer.setAttribute(svg, 'preserveAspectRatio', 'none');
			} else if (this.stretch() === false) {
				this.renderer.removeAttribute(svg, 'preserveAspectRatio');
			}
		}
	}

	private applyChanges(changes: KeyValueChanges<string, unknown>) {
		changes.forEachRemovedItem((record: KeyValueChangeRecord<string, unknown>) => this.setStyle(record.key, null));
		changes.forEachAddedItem((record: KeyValueChangeRecord<string, unknown>) => this.setStyle(record.key, record.currentValue));
		changes.forEachChangedItem((record: KeyValueChangeRecord<string, unknown>) => this.setStyle(record.key, record.currentValue));
	}

	private setStyle(nameAndUnit: string, value: unknown) {
		const [name, unit] = nameAndUnit.split('.');

		const svg = this.element.nativeElement.querySelector('svg');

		if (svg && value != null) {
			this.renderer.setStyle(svg, name, String(value) + (unit ?? ''));
		} else if (svg) {
			this.renderer.removeStyle(svg, name);
		}
	}

	private setClass(target: Element | null, previous: string|string[]|null, current: string|string[]|null) {
		if (target) {
			if (previous) {
				const klasses = (Array.isArray(previous) ? previous : previous.split(' ')).filter((klass) => klass);
				for (const k of klasses) {
					this.renderer.removeClass(target, k);
				}
			}
			if (current) {
				const klasses = (Array.isArray(current) ? current : current.split(' ')).filter((klass) => klass);
				for (const k of klasses) {
					this.renderer.addClass(target, k);
				}
			}
		}
	}

	private doAria(label: string) {
		const svg = this.element.nativeElement.querySelector('svg');
		if (svg) {
			if (label === '') {
				this.renderer.setAttribute(svg, 'aria-hidden', 'true');
				this.renderer.removeAttribute(svg, 'aria-label');
			} else {
				this.renderer.removeAttribute(svg, 'aria-hidden');
				this.renderer.setAttribute(svg, 'aria-label', label);
			}
		}
	}

}
