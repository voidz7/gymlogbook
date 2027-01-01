/**
 * iPhone keyboards cover the page instead of resizing it. While one is open, shrink the app to the visible
 * area so the bottom buttons sit above the keyboard, and keep the field being edited in view.
 */
export const watchKeyboard = () => {
  const vv = window.visualViewport;
  if (!vv) return;
  const root = document.documentElement;
  let wasOpen = false;
  const isField = (el: Element | null): el is HTMLElement => !!el && el.matches('input, textarea, select');
  const update = () => {
    const open = isField(document.activeElement) && window.innerHeight - vv.height > 120 && vv.scale < 1.05;
    root.classList.toggle('keyboard', open);
    root.style.setProperty('--vvh', `${vv.height}px`);
    root.style.setProperty('--vvt', `${vv.offsetTop}px`);
    if (open && !wasOpen) requestAnimationFrame(() => (document.activeElement as HTMLElement).scrollIntoView({ block: 'center' }));
    wasOpen = open;
  };
  vv.addEventListener('resize', update);
  vv.addEventListener('scroll', update);
  document.addEventListener('focusin', (e) => {
    if (wasOpen && isField(e.target as Element)) requestAnimationFrame(() => (e.target as HTMLElement).scrollIntoView({ block: 'nearest' }));
  });
  document.addEventListener('focusout', () => setTimeout(update, 50));
};
