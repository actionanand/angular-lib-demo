import { ElementRef, EventEmitter, NgZone, TemplateRef } from '@angular/core';
import { Observable } from 'rxjs';
import { PopoverArrowEdge } from './popover-arrow';
import { ArPopoverPositionX, ArPopoverPositionY, ArPopoverTriggerEvent, ArPopoverScrollStrategy } from './popover-types';

/** @internal */
export interface ActivePopoverArrow {
    show?: boolean;
    width?: number;
    offset?: number;
    color?: string;
    refresh: () => void;
}

export interface ArPopoverPanel {
    positionX: ArPopoverPositionX;
    positionY: ArPopoverPositionY;
    containerPositioning: boolean;
    overlapTrigger: boolean;
    triggerEvent: ArPopoverTriggerEvent;
    scrollStrategy: ArPopoverScrollStrategy;
    enterDelay: number;
    leaveDelay: number;
    targetOffsetX: number;
    targetOffsetY: number;
    arrowOffsetX: number;
    arrowWidth: number;
    arrowColor: string;
    showArrow?: boolean;
    closeOnClick: boolean;
    closeDisabled: boolean;
    setCurrentStyles: () => void;
    /** @internal */
    _setActiveArrow?(config?: ActivePopoverArrow): void;
    /** @internal */
    _setResolvedArrow?(edge: PopoverArrowEdge | undefined, align: 'start' | 'end'): void;
    templateRef: TemplateRef<any>;
    close: EventEmitter<void>;
    /** @internal */
    _closeNotifications?: Observable<void>;
    zone: NgZone;
    setPositionClasses: (x: ArPopoverPositionX, y: ArPopoverPositionY) => void;
    _emitCloseEvent: () => void;
}

export interface ArPopoverConfig {
    positionX: ArPopoverPositionX;
    positionY: ArPopoverPositionY;
    overlapTrigger: boolean;
    triggerEvent: ArPopoverTriggerEvent;
    triggerDelay: number;
    targetOffsetX: number;
    targetOffsetY: number;
    arrowOffsetX: number;
    arrowWidth: number;
    arrowColor: string;
    showArrow?: boolean;
    closeOnClick: boolean;
}

export interface ArTarget {
    _elementRef: ElementRef;
}
