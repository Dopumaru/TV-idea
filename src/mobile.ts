/** No celular o player fica no topo: ao escolher algo na lista, volta para ele. */
export function scrollToPlayerOnMobile(): void {
  if (window.matchMedia('(max-width: 760px)').matches) window.scrollTo({ top: 0, behavior: 'smooth' });
}
