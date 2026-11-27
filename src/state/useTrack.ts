import { useCallback } from 'react';
import { trackEvent, type AnalyticsEventName, type AnalyticsSurface } from '../lib/analytics.ts';
import { useFirebaseAuth } from './FirebaseAuthContext.tsx';

/**
 * Component-level tracking bound to the signed-in user.
 * No-op when signed out or in admin "Modo Teste" (demo data is never measured).
 */
export function useTrack(surface: AnalyticsSurface) {
  const { user, demoMode } = useFirebaseAuth();
  const uid = user && !demoMode ? user.uid : null;
  return useCallback(
    (name: AnalyticsEventName, ctx: { page?: string; entityType?: string; entityId?: string } = {}) =>
      trackEvent(uid, name, { surface, ...ctx }),
    [uid, surface]
  );
}
