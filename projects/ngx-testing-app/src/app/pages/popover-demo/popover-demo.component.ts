import { Component, TemplateRef, DestroyRef, inject, model, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { ArPopoverService, ArPopoverRef, ArPopoverTemplateContext, ArPopover, ArPopoverTrigger, ArPopoverTarget } from '@ng-ar/popover';
@Component({
    selector: 'app-demo-popover-content',
    template: '<strong>Dynamic component</strong><p>Skills: {{ ref.data?.skills?.join(", ") }}</p><button type="button" (click)="ref.close(\'Component saved\')">Close with result</button>'
})
export class DemoPopoverContentComponent {
  readonly ref = inject<ArPopoverRef<{skills: number[]}, string>>(ArPopoverRef);
}

@Component({
  selector: 'app-demo-arrow-visibility',
    template: '<label><input #checkbox type="checkbox" [checked]="visible()" (change)="visible.set(checkbox.checked)"> Show arrow</label>',
})
export class DemoArrowVisibilityComponent {
  readonly visible = model(true);
}

@Component({
    selector: 'app-popover-demo',
    templateUrl: './popover-demo.component.html',
    styleUrls: ['./popover-demo.component.scss'],
    imports: [ArPopover, ArPopoverTrigger, ArPopoverTarget, DemoArrowVisibilityComponent]
})
export class PopoverDemoComponent {
  status = 'Ready';
  selected = 'None';
  showArrow = true;
  readonly serviceResult = signal('None');
  private readonly service = inject(ArPopoverService);
  private readonly destroyRef = inject(DestroyRef);
  showText(origin: HTMLElement, showArrow = true): void { this.open(origin, 'Popover with plain text', showArrow); }
  showTemplate(origin: HTMLElement, template: TemplateRef<ArPopoverTemplateContext<{skills:number[]},string>>): void { this.open(origin, template); }
  showComponent(origin: HTMLElement): void { this.open(origin, DemoPopoverContentComponent); }
  private open(origin: HTMLElement, content: string | TemplateRef<ArPopoverTemplateContext<{skills:number[]},string>> | typeof DemoPopoverContentComponent, showArrow = true): void {
    const ref = this.service.open<{ skills: number[] }, string>({ origin, content, data: { skills: [1, 2, 3, 4, 5] }, width: 280, showArrow });
    ref.afterClosed$.pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => ref.close())
    ).subscribe(event => this.serviceResult.set(event.data || event.type));
  }
}
