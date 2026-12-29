/** The shareable preview: the real app, empty. No made-up numbers. */
import * as repo from '../data/repository';

export async function startPreview(): Promise<void> {
  const bar = document.createElement('p');
  bar.textContent = 'Preview, starts empty. Your real numbers are in your own P90.';
  bar.style.cssText = 'margin:0;padding:8px 14px;background:#2A3137;color:#F4F6F1;font:600 13px system-ui;text-align:center';
  document.body.prepend(bar);
  await repo.ensureInitialized();
  await repo.updateSettings({ tourDone: true });
}
