/**
 * Throws an exception for the case when popover trigger doesn't have a valid ng-ar-popover instance
 */
export function throwArPopoverMissingError() {
  throw Error(`ng-ar-popover-trigger: must pass in an ng-ar-popover instance.

    Example:
      <ng-ar-popover #popover="arPopover"></ng-ar-popover>
      <button [arPopoverTriggerFor]="popover"></button>`);
}

/**
 * Throws an exception for the case when popover's arPopoverPositionX value isn't valid.
 * In other words, it doesn't match 'before' or 'after'.
 */
export function throwArPopoverInvalidPositionX() {
  throw Error(`arPopoverPositionX value must be either 'before' or after'.
      Example: <ng-ar-popover arPopoverPositionX="before" #popover="arPopover"></ng-ar-popover>`);
}

/**
 * Throws an exception for the case when popover's arPopoverPositionY value isn't valid.
 * In other words, it doesn't match 'above' or 'below'.
 */
export function throwArPopoverInvalidPositionY() {
  throw Error(`arPopoverPositionY value must be either 'above' or below'.
      Example: <ng-ar-popover arPopoverPositionY="above" #popover="arPopover"></ng-ar-popover>`);
}
