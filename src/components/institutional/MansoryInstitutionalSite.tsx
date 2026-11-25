import { useEffect, useState } from 'react';
import { SellerPlanDefinition } from '../../state/types.ts';
import {
  DEFAULT_METRICS,
  DEFAULT_SOCIAL_LINKS,
  INSTITUTIONAL_STORAGE_KEYS,
  InstitutionalLeadRecord,
  InstitutionalMetricItem,
  InstitutionalRoute,
  SocialLinksConfig,
} from './mansoryData.ts';
import { InstitutionalHeader } from './InstitutionalHeader.tsx';
import { InstitutionalFooter } from './InstitutionalFooter.tsx';
import { InstitutionalSubpages } from './InstitutionalSubpages.tsx';

interface MansoryInstitutionalSiteProps {
  sellerPlans: SellerPlanDefinition[];
  onOpenPlatform: (mode?: 'creator' | 'seller' | 'admin') => void;
  externalRegistrationRequest?: { type: 'marca' | 'creator'; nonce: number } | null;
}

function loadJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function MansoryInstitutionalSite({
  sellerPlans,
  onOpenPlatform,
  externalRegistrationRequest,
}: MansoryInstitutionalSiteProps) {
  const [activeRoute, setActiveRoute] = useState<Exclude<InstitutionalRoute, 'inicio'>>('para-creators');
  const [contactFormType, setContactFormType] = useState<'marca' | 'creator'>('creator');
  const [scrollToCreatorsFormNonce, setScrollToCreatorsFormNonce] = useState(0);

  const [metrics, setMetrics] = useState<InstitutionalMetricItem[]>(() =>
    loadJsonStorage<InstitutionalMetricItem[]>(
      INSTITUTIONAL_STORAGE_KEYS.metrics,
      DEFAULT_METRICS,
    ),
  );

  const [socialLinks, setSocialLinks] = useState<SocialLinksConfig>(() =>
    loadJsonStorage<SocialLinksConfig>(
      INSTITUTIONAL_STORAGE_KEYS.social,
      DEFAULT_SOCIAL_LINKS,
    ),
  );

  const [leads, setLeads] = useState<InstitutionalLeadRecord[]>(() =>
    loadJsonStorage<InstitutionalLeadRecord[]>(INSTITUTIONAL_STORAGE_KEYS.leads, []),
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(INSTITUTIONAL_STORAGE_KEYS.metrics, JSON.stringify(metrics));
    } catch {
      // Ignore storage quota errors
    }
  }, [metrics]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        INSTITUTIONAL_STORAGE_KEYS.social,
        JSON.stringify(socialLinks),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [socialLinks]);

  useEffect(() => {
    try {
      window.localStorage.setItem(INSTITUTIONAL_STORAGE_KEYS.leads, JSON.stringify(leads));
    } catch {
      // Ignore storage quota errors
    }
  }, [leads]);

  useEffect(() => {
    if (!externalRegistrationRequest) return;
    if (externalRegistrationRequest.type === 'marca') {
      setContactFormType('marca');
      setActiveRoute('contato');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setContactFormType('creator');
    setActiveRoute('para-creators');
    setScrollToCreatorsFormNonce((n) => n + 1);
  }, [externalRegistrationRequest]);

  const handleNavigate = (route: InstitutionalRoute) => {
    const normalizedRoute: Exclude<InstitutionalRoute, 'inicio'> =
      route === 'inicio' ? 'para-creators' : route;
    if (normalizedRoute === 'para-creators') {
      setContactFormType('creator');
    }
    setActiveRoute(normalizedRoute);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleRequestRegistration = (type: 'marca' | 'creator') => {
    if (type === 'marca') {
      setContactFormType('marca');
      setActiveRoute('contato');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setContactFormType('creator');
    setActiveRoute('para-creators');
    setScrollToCreatorsFormNonce((n) => n + 1);
  };

  const handleSubmitLead = (record: InstitutionalLeadRecord) => {
    setLeads((prev) => [record, ...prev]);
  };

  return (
    <div className="relative min-h-screen flex flex-col bg-[#FAFAFA] text-[#0F1016] overflow-x-clip">
      {/* Subtle Midnight Dark Blue ambient top radial glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 h-[420px] w-[780px] max-w-full rounded-full bg-[#0B1530]/[0.06] blur-[120px]"
      />
      <InstitutionalHeader
        activeRoute={activeRoute}
        onNavigate={handleNavigate}
        onOpenPlatform={onOpenPlatform}
      />

      <main className="relative z-10 flex-1">
        <InstitutionalSubpages
          route={activeRoute}
          metrics={metrics}
          onSaveMetrics={setMetrics}
          sellerPlans={sellerPlans}
          onNavigate={handleNavigate}
          onRequestRegistration={handleRequestRegistration}
          onOpenPlatform={onOpenPlatform}
          onSubmitLead={handleSubmitLead}
          contactFormType={contactFormType}
          onChangeContactFormType={setContactFormType}
          scrollToCreatorsFormNonce={scrollToCreatorsFormNonce}
        />
      </main>

      <InstitutionalFooter
        socialLinks={socialLinks}
        onUpdateSocialLinks={setSocialLinks}
        onNavigate={handleNavigate}
        onOpenPlatform={onOpenPlatform}
      />
    </div>
  );
}
