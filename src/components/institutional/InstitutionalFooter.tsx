import { useState } from 'react';
import { Check, ExternalLink, Settings2, X } from 'lucide-react';
import { InstitutionalRoute, SocialLinksConfig } from './mansoryData.ts';
import { MansoryWordmark } from './MansoryMark.tsx';

interface InstitutionalFooterProps {
  socialLinks: SocialLinksConfig;
  onUpdateSocialLinks: (next: SocialLinksConfig) => void;
  onNavigate: (route: InstitutionalRoute) => void;
  onOpenPlatform: (mode?: 'creator' | 'seller' | 'admin') => void;
}

const SOCIAL_NETWORKS: Array<{
  key: keyof SocialLinksConfig;
  label: string;
  placeholder: string;
}> = [
  { key: 'instagram', label: 'Instagram', placeholder: 'https://instagram.com/sua_conta' },
  { key: 'tiktok', label: 'TikTok', placeholder: 'https://tiktok.com/@sua_conta' },
  { key: 'linkedin', label: 'LinkedIn', placeholder: 'https://linkedin.com/company/mansory' },
  { key: 'youtube', label: 'YouTube', placeholder: 'https://youtube.com/@sua_conta' },
];

export function InstitutionalFooter({
  socialLinks,
  onUpdateSocialLinks,
  onNavigate,
  onOpenPlatform,
}: InstitutionalFooterProps) {
  const [configOpen, setConfigOpen] = useState(false);
  const [draft, setDraft] = useState<SocialLinksConfig>(socialLinks);
  const [notice, setNotice] = useState<string | null>(null);

  const openConfig = () => {
    setDraft(socialLinks);
    setConfigOpen(true);
    setNotice(null);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateSocialLinks({
      instagram: draft.instagram.trim(),
      tiktok: draft.tiktok.trim(),
      linkedin: draft.linkedin.trim(),
      youtube: draft.youtube.trim(),
    });
    setConfigOpen(false);
    setNotice('Links das redes sociais atualizados.');
  };

  return (
    <footer className="relative overflow-hidden border-t border-[#E2E8F0] bg-white text-[#0F1016]">
      {/* Subtle Midnight Dark Blue & Luminous Blue ambient corner orbs */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-[#0B1530]/10 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-[#38BDF8]/12 blur-3xl"
      />

      <div className="relative z-10 mx-auto max-w-6xl px-4 pb-10 pt-14 sm:px-6 lg:px-8 lg:pt-20">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12 md:gap-8">
          {/* Brand Block */}
          <div className="md:col-span-5 space-y-5">
            <button
              type="button"
              onClick={() => onNavigate('para-creators')}
              className="inline-flex text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0B1530]"
              aria-label="MANSORY CO — Para Criadores"
            >
              <MansoryWordmark tone="dark" showMark size="md" />
            </button>
            <p className="font-display text-2xl sm:text-[1.7rem] font-semibold tracking-[-0.03em] leading-[1.2] text-[#0F1016] max-w-sm">
              Criação. Comércio. Crescimento.
            </p>
            <p className="text-sm text-[#4A4B57] leading-relaxed max-w-sm">
              Você cria. Sua marca cresce. A operação acompanha.
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => onOpenPlatform('creator')}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-gradient-to-br from-[#0B1530] to-[#060C1E] px-5 py-2 text-xs font-bold text-white shadow-sm shadow-[#0B1530]/20 hover:from-[#132652] hover:to-[#0B1530] transition-all whitespace-nowrap shrink-0"
              >
                Acessar Plataforma Mansory
              </button>
            </div>
          </div>

          {/* Column 1: Institutional Links */}
          <div className="md:col-span-3 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-[#6E7080]">
              Navegação
            </h3>
            <ul className="space-y-2.5 text-sm text-[#4A4B57]">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('para-creators')}
                  className="hover:text-[#0B1530] hover:underline decoration-[#0B1530] underline-offset-4 transition-colors"
                >
                  Para Criadores
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('para-marcas')}
                  className="hover:text-[#0B1530] hover:underline decoration-[#0B1530] underline-offset-4 transition-colors"
                >
                  Para Marcas
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('ecossistema')}
                  className="hover:text-[#0B1530] hover:underline decoration-[#0B1530] underline-offset-4 transition-colors"
                >
                  Ecossistema
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('sobre')}
                  className="hover:text-[#0B1530] hover:underline decoration-[#0B1530] underline-offset-4 transition-colors"
                >
                  Sobre
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('contato')}
                  className="hover:text-[#0B1530] hover:underline decoration-[#0B1530] underline-offset-4 transition-colors"
                >
                  Contato
                </button>
              </li>
            </ul>
          </div>

          {/* Column 2: Legal & Configurable Socials */}
          <div className="md:col-span-4 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-[#6E7080]">
                Redes & Conformidade
              </h3>
              <button
                type="button"
                onClick={openConfig}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-[#FAFAFA] px-3 py-1 text-xs font-semibold text-[#4A4B57] hover:border-[#0B1530]/40 hover:text-[#0B1530] transition-colors whitespace-nowrap shrink-0"
              >
                <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
                Configurar redes
              </button>
            </div>

            <ul className="space-y-2.5 text-sm text-[#4A4B57]">
              {SOCIAL_NETWORKS.map((net) => {
                const url = socialLinks[net.key];
                const hasValidUrl = /^https?:\/\//i.test(url);
                return (
                  <li key={net.key}>
                    {hasValidUrl ? (
                      <a
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 hover:text-[#0B1530] hover:underline decoration-[#0B1530] underline-offset-4 transition-colors"
                      >
                        <span>{net.label}</span>
                        <ExternalLink className="h-3.5 w-3.5 opacity-70" aria-hidden="true" />
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={openConfig}
                        className="inline-flex items-center gap-2 text-[#6E7080] hover:text-[#0B1530] transition-colors"
                      >
                        <span>{net.label}</span>
                        <span className="text-xs text-[#6E7080]/70">· link configurável</span>
                      </button>
                    )}
                  </li>
                );
              })}

              <li className="pt-2 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => onNavigate('privacidade')}
                  className="hover:text-[#0B1530] hover:underline decoration-[#0B1530] underline-offset-4 transition-colors"
                >
                  Privacidade
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('termos')}
                  className="hover:text-[#0B1530] hover:underline decoration-[#0B1530] underline-offset-4 transition-colors"
                >
                  Termos de Uso
                </button>
              </li>
            </ul>

            {notice && (
              <p className="text-xs text-[#0F1016] flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-[#0B1530]" aria-hidden="true" />
                {notice}
              </p>
            )}
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-[#E2E8F0] pt-6 text-xs text-[#6E7080] sm:flex-row sm:items-center sm:justify-between">
          <span>© 2026 MANSORY CO. Todos os direitos reservados.</span>
          <span>Conectamos marcas e criadores para transformar conteúdo em vendas.</span>
        </div>
      </div>

      {/* Configurable Social Links Drawer/Modal */}
      {configOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="social-config-title"
        >
          <div className="w-full max-w-md rounded-3xl border border-[#E2E8F0] bg-white p-6 text-[#0F1016] shadow-2xl">
            <div className="flex items-center justify-between gap-4 border-b border-[#E2E8F0] pb-4">
              <div>
                <h2 id="social-config-title" className="font-display text-lg font-bold text-[#0F1016]">
                  Links de Redes Sociais
                </h2>
                <p className="mt-0.5 text-xs text-[#4A4B57]">
                  Informe apenas URLs oficiais da Mansory. Campos vazios permanecem sem link ativo.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setConfigOpen(false)}
                className="rounded-full p-1.5 text-[#6E7080] hover:bg-[#F1F5FA] hover:text-[#0F1016]"
                aria-label="Fechar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-5 space-y-4">
              {SOCIAL_NETWORKS.map((net) => (
                <div key={net.key} className="space-y-1.5">
                  <label
                    htmlFor={`social-${net.key}`}
                    className="block text-xs font-semibold text-[#0F1016]"
                  >
                    {net.label}
                  </label>
                  <input
                    id={`social-${net.key}`}
                    type="url"
                    value={draft[net.key]}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, [net.key]: e.target.value }))
                    }
                    placeholder={net.placeholder}
                    className="w-full rounded-xl border border-[#E2E8F0] bg-[#FAFAFA] px-3.5 py-2.5 text-sm text-[#0F1016] placeholder:text-[#6E7080]/70 focus:border-[#0B1530] focus:bg-white focus:outline-none"
                  />
                </div>
              ))}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setConfigOpen(false)}
                  className="min-h-[40px] rounded-full border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-semibold text-[#4A4B57] hover:bg-[#F1F5FA] whitespace-nowrap shrink-0"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="min-h-[40px] rounded-full bg-gradient-to-br from-[#0B1530] to-[#060C1E] px-5 py-2 text-xs font-bold text-white shadow-md shadow-[#0B1530]/25 hover:from-[#132652] hover:to-[#0B1530] whitespace-nowrap shrink-0 transition-all"
                >
                  Salvar links
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </footer>
  );
}
