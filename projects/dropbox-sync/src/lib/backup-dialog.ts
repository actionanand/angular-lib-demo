/** Keep a modal inside the visible area while the mobile keyboard is shown. */
export function trackBackupDialogViewport(dialog: HTMLDialogElement): (() => void) | undefined {
  const view = dialog.ownerDocument.defaultView;
  const viewport = view?.visualViewport;
  if (!view || !viewport) return;
  const resize = () => {
    const inset = viewport.scale === 1 ? Math.max(0, view.innerHeight - viewport.height - viewport.offsetTop) : 0;
    dialog.style.setProperty('--ds-viewport-inset', `${inset}px`);
  };
  viewport.addEventListener('resize', resize);
  viewport.addEventListener('scroll', resize);
  resize();
  return () => {
    viewport.removeEventListener('resize', resize);
    viewport.removeEventListener('scroll', resize);
    dialog.style.removeProperty('--ds-viewport-inset');
  };
}

/** Find the panel control that opened the workflow before a loader can take focus. */
export function backupDialogOpener(host: HTMLElement): HTMLElement | undefined {
  const active = host.ownerDocument.activeElement;
  return active instanceof HTMLElement && host.contains(active) && !active.closest('dialog') ? active : undefined;
}

export function restoreBackupDialogFocus(opener: HTMLElement | undefined, current: () => boolean): void {
  if (!opener || !current()) return;
  opener.focus({ preventScroll: true });
  if (opener.ownerDocument.activeElement !== opener) opener.ownerDocument.defaultView?.requestAnimationFrame(() => {
    if (current()) opener.focus({ preventScroll: true });
  });
}
