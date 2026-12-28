/** A small tap you can feel. Android vibrates; on iPhone a hidden switch gives the system tick where iOS allows it, and nothing happens where it does not. */
let label: HTMLLabelElement | null = null;

export function haptic(pattern: number | number[] = 10): void {
  try {
    if (typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
      return;
    }
    if (!label) {
      label = document.createElement('label');
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.setAttribute('switch', '');
      box.tabIndex = -1;
      label.setAttribute('aria-hidden', 'true');
      label.style.display = 'none';
      label.append(box);
      document.head.append(label);
    }
    label.click();
  } catch {
    /* only a nicety */
  }
}
