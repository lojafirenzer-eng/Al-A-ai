import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useCreatorRewardsStore } from '../state/useCreatorRewardsStore.tsx';

export type NotificationCategory = 'registrationApproval' | 'videoReviews' | 'newCampaigns';

export interface NotificationPreferences {
  enabled: boolean;
  registrationApproval: boolean;
  videoReviews: boolean;
  newCampaigns: boolean;
}

export type BrowserNotificationPermission = 'default' | 'granted' | 'denied' | 'unsupported';

const STORAGE_KEY = 'mansory_notification_prefs_v1';

const DEFAULT_PREFS: NotificationPreferences = {
  enabled: false,
  registrationApproval: true,
  videoReviews: true,
  newCampaigns: true,
};

function readStoredPrefs(): NotificationPreferences {
  if (typeof window === 'undefined') return DEFAULT_PREFS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<NotificationPreferences>;
    return {
      enabled: Boolean(parsed.enabled),
      registrationApproval: parsed.registrationApproval ?? true,
      videoReviews: parsed.videoReviews ?? true,
      newCampaigns: parsed.newCampaigns ?? true,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

function getBrowserPermission(): BrowserNotificationPermission {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  return Notification.permission;
}

async function dispatchSystemNotification(payload: {
  title: string;
  body: string;
  tag?: string;
}): Promise<boolean> {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') return false;
  if (Notification.permission !== 'granted') return false;

  const options: NotificationOptions = {
    body: payload.body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: payload.tag || `mansory-${Date.now()}`,
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(payload.title, options);
        return true;
      }
    }
  } catch {
    // Fallback to Window Notification below
  }

  try {
    new Notification(payload.title, options);
    return true;
  } catch {
    return false;
  }
}

interface AppNotificationsContextValue {
  permission: BrowserNotificationPermission;
  prefs: NotificationPreferences;
  isActive: boolean;
  requestAndEnable: () => Promise<{ ok: boolean; status: BrowserNotificationPermission }>;
  disableNotifications: () => void;
  toggleCategory: (category: NotificationCategory) => void;
  sendAppNotification: (
    category: NotificationCategory,
    payload: { title: string; body: string; tag?: string }
  ) => Promise<boolean>;
  sendTestNotification: () => Promise<boolean>;
}

const AppNotificationsContext = createContext<AppNotificationsContextValue | null>(null);

export function AppNotificationsProvider({ children }: { children: React.ReactNode }) {
  const [permission, setPermission] = useState<BrowserNotificationPermission>(() =>
    getBrowserPermission()
  );
  const [prefs, setPrefs] = useState<NotificationPreferences>(() => readStoredPrefs());

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage quota errors
    }
  }, [prefs]);

  useEffect(() => {
    const syncPermission = () => setPermission(getBrowserPermission());
    window.addEventListener('focus', syncPermission);
    document.addEventListener('visibilitychange', syncPermission);
    return () => {
      window.removeEventListener('focus', syncPermission);
      document.removeEventListener('visibilitychange', syncPermission);
    };
  }, []);

  const isActive = permission === 'granted' && prefs.enabled;

  const requestAndEnable = useCallback(async () => {
    if (typeof window === 'undefined' || typeof Notification === 'undefined') {
      setPermission('unsupported');
      return { ok: false, status: 'unsupported' as BrowserNotificationPermission };
    }

    let result: NotificationPermission = Notification.permission;
    if (result === 'default') {
      try {
        result = await Notification.requestPermission();
      } catch {
        result = Notification.permission;
      }
    }

    setPermission(result);
    if (result === 'granted') {
      setPrefs((prev) => ({ ...prev, enabled: true }));
      return { ok: true, status: result };
    }
    return { ok: false, status: result };
  }, []);

  const disableNotifications = useCallback(() => {
    setPrefs((prev) => ({ ...prev, enabled: false }));
  }, []);

  const toggleCategory = useCallback((category: NotificationCategory) => {
    setPrefs((prev) => ({ ...prev, [category]: !prev[category] }));
  }, []);

  const sendAppNotification = useCallback(
    async (
      category: NotificationCategory,
      payload: { title: string; body: string; tag?: string }
    ) => {
      if (getBrowserPermission() !== 'granted') return false;
      if (!prefs.enabled || !prefs[category]) return false;
      return dispatchSystemNotification(payload);
    },
    [prefs]
  );

  const sendTestNotification = useCallback(async () => {
    const status = getBrowserPermission();
    if (status !== 'granted') {
      const req = await requestAndEnable();
      if (!req.ok) return false;
    }
    return dispatchSystemNotification({
      title: 'Notificações Mansory ativadas',
      body: 'Você receberá avisos sobre aprovação de cadastro, vídeos revisados e novas campanhas.',
      tag: 'mansory-test',
    });
  }, [requestAndEnable]);

  return (
    <AppNotificationsContext.Provider
      value={{
        permission,
        prefs,
        isActive,
        requestAndEnable,
        disableNotifications,
        toggleCategory,
        sendAppNotification,
        sendTestNotification,
      }}
    >
      {children}
    </AppNotificationsContext.Provider>
  );
}

export function useAppNotifications() {
  const ctx = useContext(AppNotificationsContext);
  if (!ctx) {
    throw new Error('useAppNotifications must be used inside AppNotificationsProvider');
  }
  return ctx;
}

/**
 * Listens to live Creator/Campaign state changes and dispatches real browser/PWA notifications
 * for the 3 selected categories:
 * 1. Aprovação de cadastro
 * 2. Vídeos revisados
 * 3. Novas campanhas
 */
export function AppNotificationWatcher() {
  const { state, activeCreator, hasRealCreatorProfile } = useCreatorRewardsStore();
  const { isActive, sendAppNotification } = useAppNotifications();

  const initializedRef = useRef(false);
  const prevCreatorStatusRef = useRef<string | null>(null);
  const prevVideoStatusRef = useRef<Map<string, string>>(new Map());
  const prevCampaignIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const currentStatus = hasRealCreatorProfile ? activeCreator.verificationStatus : null;
    const myVideos = state.videos.filter((v) => v.creatorId === activeCreator.id);
    const currentCampaignIds = new Set<string>([
      ...state.products.map((p) => `prod:${p.id}`),
      ...state.sampleCampaigns.map((c) => `smp:${c.id}`),
      ...state.commissionCampaigns.map((c) => `com:${c.id}`),
    ]);

    if (!initializedRef.current) {
      initializedRef.current = true;
      prevCreatorStatusRef.current = currentStatus;
      prevVideoStatusRef.current = new Map(myVideos.map((v) => [v.id, v.status]));
      prevCampaignIdsRef.current = currentCampaignIds;
      return;
    }

    if (isActive) {
      // 1. Aprovação de cadastro
      const prevStatus = prevCreatorStatusRef.current;
      if (prevStatus && currentStatus && prevStatus !== currentStatus) {
        if (currentStatus === 'Aprovado') {
          void sendAppNotification('registrationApproval', {
            title: 'Cadastro aprovado na Mansory!',
            body: 'Seu perfil foi aprovado pela equipe. O acesso completo ao Portal do Criador já está liberado.',
            tag: `mansory-approval-${activeCreator.id}`,
          });
        } else if (currentStatus === 'Recusado') {
          void sendAppNotification('registrationApproval', {
            title: 'Atualização da sua triagem Mansory',
            body: 'Sua análise cadastral foi concluída. Abra o painel para consultar os detalhes e falar com o suporte.',
            tag: `mansory-rejection-${activeCreator.id}`,
          });
        }
      }

      // 2. Vídeos revisados
      for (const v of myVideos) {
        const prevVStatus = prevVideoStatusRef.current.get(v.id);
        if (prevVStatus && prevVStatus !== v.status) {
          if (v.status === 'aprovado') {
            void sendAppNotification('videoReviews', {
              title: 'Vídeo aprovado na Mansory!',
              body: `Seu vídeo de ${v.productName} foi aprovado (+${v.creditsAwarded} CC).`,
              tag: `mansory-video-${v.id}`,
            });
          } else if (v.status === 'reprovado' || v.status === 'strike') {
            void sendAppNotification('videoReviews', {
              title: 'Retorno de revisão de vídeo',
              body: `Seu vídeo de ${v.productName} recebeu um retorno da equipe. Confira no painel.`,
              tag: `mansory-video-${v.id}`,
            });
          }
        }
      }

      // 3. Novas campanhas
      let newCount = 0;
      let latestTitle = '';
      for (const id of currentCampaignIds) {
        if (!prevCampaignIdsRef.current.has(id)) {
          newCount += 1;
          if (id.startsWith('prod:')) {
            const p = state.products.find((item) => `prod:${item.id}` === id);
            if (p) latestTitle = p.name;
          } else if (id.startsWith('smp:')) {
            const c = state.sampleCampaigns.find((item) => `smp:${item.id}` === id);
            if (c) latestTitle = c.productName;
          } else if (id.startsWith('com:')) {
            const c = state.commissionCampaigns.find((item) => `com:${item.id}` === id);
            if (c) latestTitle = c.campaignName;
          }
        }
      }
      if (newCount > 0) {
        void sendAppNotification('newCampaigns', {
          title: newCount === 1 ? 'Nova campanha disponível!' : `${newCount} novas campanhas disponíveis!`,
          body: latestTitle
            ? `Confira agora: ${latestTitle} já está aberta no catálogo da Mansory.`
            : 'Novas oportunidades de produtos e amostras chegaram ao catálogo.',
          tag: 'mansory-new-campaigns',
        });
      }
    }

    prevCreatorStatusRef.current = currentStatus;
    prevVideoStatusRef.current = new Map(myVideos.map((v) => [v.id, v.status]));
    prevCampaignIdsRef.current = currentCampaignIds;
  }, [
    isActive,
    hasRealCreatorProfile,
    activeCreator.id,
    activeCreator.verificationStatus,
    state.videos,
    state.products,
    state.sampleCampaigns,
    state.commissionCampaigns,
    sendAppNotification,
  ]);

  return null;
}
