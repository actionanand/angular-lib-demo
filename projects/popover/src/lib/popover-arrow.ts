import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { ConnectedPosition } from '@angular/cdk/overlay';

export type PopoverArrowEdge = 'top' | 'bottom' | 'left' | 'right';

export function getPopoverArrowEdge(pair: ConnectedPosition, rtl: boolean): PopoverArrowEdge | undefined {
  if (pair.originY === 'bottom' && pair.overlayY === 'top') return 'top';
  if (pair.originY === 'top' && pair.overlayY === 'bottom') return 'bottom';
  if (pair.originX === 'end' && pair.overlayX === 'start') return rtl ? 'right' : 'left';
  if (pair.originX === 'start' && pair.overlayX === 'end') return rtl ? 'left' : 'right';
  return undefined;
}

@Component({
  selector: 'ng-ar-popover-arrow',

  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    'class': 'ng-ar-popover-direction-arrow',
    'aria-hidden': 'true',
    '[attr.data-edge]': 'edge()',
    '[attr.data-align]': 'align()',
    '[style.--ar-arrow-offset]': 'offset() === undefined ? "50%" : offset() + "px"',
    '[style.--ar-arrow-fill]': 'color()',
  },
  template: `
    <svg viewBox="0 0 2 1" preserveAspectRatio="none" focusable="false">
      <polyline points="0,1 1,0 2,1" vector-effect="non-scaling-stroke" />
    </svg>
  `,
  styleUrl: './popover-arrow.scss',
})
export class PopoverArrow {
  readonly edge = input.required<PopoverArrowEdge>();
  readonly align = input<'start' | 'end'>('start');
  readonly offset = input<number>();
  readonly color = input('var(--ar-popover-background, #fff)');
}
