const fallbackStack: { dialog: HTMLDialogElement; layer: HTMLElement }[] = [];
const controlsSelector = 'button, input, select, textarea, a[href], [tabindex]';

function focusableControls(dialog: HTMLDialogElement): HTMLElement[] {
  return Array.from(dialog.querySelectorAll<HTMLElement>(controlsSelector)).filter(control =>
    control.tabIndex >= 0 && !control.matches(':disabled') && control.getClientRects().length > 0);
}

function activeDialog(): HTMLDialogElement | undefined {
  return fallbackStack[fallbackStack.length - 1]?.dialog;
}

function keepModalFocus(event: FocusEvent): void {
  const dialog = activeDialog();
  if (dialog && !dialog.closest('[inert]') && event.target instanceof Node && !dialog.contains(event.target)) {
    (focusableControls(dialog)[0] || dialog).focus({ preventScroll: true });
  }
}

function handleModalKey(event: KeyboardEvent): void {
  const dialog = activeDialog();
  if (!dialog) return;
  if (event.key === 'Escape' || event.key === 'Esc') {
    event.preventDefault();
    event.stopPropagation();
    if (!dialog.closest('[inert]')) dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
  } else if (event.key === 'Tab') {
    event.preventDefault();
    if (dialog.closest('[inert]')) return;
    const controls = focusableControls(dialog);
    const index = controls.indexOf(document.activeElement as HTMLElement);
    const next = event.shiftKey ? (index > 0 ? index - 1 : controls.length - 1) : (index + 1) % controls.length;
    (controls[next] || dialog).focus({ preventScroll: true });
  }
}

function bindBackdrop(target: HTMLElement, hitBackdrop: (event: MouseEvent) => boolean, dismiss: () => void): void {
  let pressed = false;
  const rememberPress = (event: MouseEvent) => { pressed = hitBackdrop(event); };
  target.addEventListener('pointerdown', rememberPress);
  if (!('PointerEvent' in window)) target.addEventListener('mousedown', rememberPress);
  target.addEventListener('click', event => {
    const shouldDismiss = pressed && hitBackdrop(event);
    pressed = false;
    if (shouldDismiss) dismiss();
  });
}

export function openModal(dialog: HTMLDialogElement, dismiss?: () => void): void {
  if (dialog.hasAttribute('open')) return;
  if (typeof dialog.showModal === 'function' && typeof dialog.close === 'function') {
    if (dismiss) bindBackdrop(dialog, event => {
      const rect = dialog.getBoundingClientRect();
      return event.target === dialog && (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom);
    }, dismiss);
    dialog.showModal();
    return;
  }

  const layer = document.createElement('div');
  layer.className = 'modal-layer';
  if (dialog.id) layer.setAttribute('data-modal-for', dialog.id);
  if (dismiss) bindBackdrop(layer, event => event.target === layer, dismiss);
  dialog.parentNode!.insertBefore(layer, dialog);
  layer.appendChild(dialog);
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('open', '');
  dialog.tabIndex = -1;
  if (!fallbackStack.length) {
    document.addEventListener('focusin', keepModalFocus, true);
    document.addEventListener('keydown', handleModalKey, true);
  }
  fallbackStack.push({ dialog, layer });
  if (!dialog.closest('[inert]')) (focusableControls(dialog)[0] || dialog).focus({ preventScroll: true });
}

export function closeModal(dialog: HTMLDialogElement): void {
  if (!dialog.hasAttribute('open')) return;
  const index = fallbackStack.findIndex(entry => entry.dialog === dialog);
  if (index < 0) { dialog.close(); return; }
  const [{ layer }] = fallbackStack.splice(index, 1);
  dialog.removeAttribute('open');
  layer.parentNode?.insertBefore(dialog, layer);
  layer.remove();
  if (!fallbackStack.length) {
    document.removeEventListener('focusin', keepModalFocus, true);
    document.removeEventListener('keydown', handleModalKey, true);
  }
}
