import { ElementRef, EventEmitter, NgZone, TemplateRef } from '@angular/core';
import { ArPopoverPositionX, ArPopoverPositionY, ArPopoverTriggerEvent, ArPopoverScrollStrategy } from './popover-types';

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
    closeOnClick: boolean;
    closeDisabled: boolean;
    setCurrentStyles: () => void;
    templateRef: TemplateRef<any>;
    close: EventEmitter<void>;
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
    closeOnClick: boolean;
}

export interface ArTarget {
    _elementRef: ElementRef;
}
