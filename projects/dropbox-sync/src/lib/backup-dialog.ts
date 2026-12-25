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
