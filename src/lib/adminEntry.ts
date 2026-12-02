/**
 * Em /admin o admin chega na visão Admin, mas só na chegada: depois disso o seletor
 * Criador · Lojista · Admin precisa funcionar (antes a regra rodava a cada troca e
 * desfazia a escolha). PURE.
 */
export function shouldLandOnAdmin(p: {
  isAdminEntry: boolean;
  authReady: boolean;
  isAdmin: boolean;
  alreadyLanded: boolean;
  mode: 'creator' | 'seller' | 'admin';
}): boolean {
  return p.isAdminEntry && p.authReady && p.isAdmin && !p.alreadyLanded && p.mode !== 'admin';
}
