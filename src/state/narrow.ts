/** Phone-sized layout: the sidebars are drawers over the note. Keep in step with the media queries in the CSS. */
const query = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(max-width: 720px)') : null;

export const isNarrow = (): boolean => query?.matches ?? false;

export function onNarrowChange(listener: (narrow: boolean) => void): () => void {
  const handle = () => listener(isNarrow());
  query?.addEventListener('change', handle);
  return () => query?.removeEventListener('change', handle);
}
