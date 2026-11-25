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
    <footer className="relative overflow-hidden border-t border-white/10 bg-[#111111] text-white">
      {/* Subtle purple & lilac ambient corner orbs */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-[#A82BEF]/15 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-[#70219A]/20 blur-3xl"
      />

      <div className="relative z-10 mx-auto max-w-6xl px-4 pb-10 pt-14 sm:px-6 lg:px-8 lg:pt-20">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12 md:gap-8">
          {/* Brand Block */}
          <div className="md:col-span-5 space-y-5">
            <button
              type="button"
              onClick={() => onNavigate('para-creators')}
              className="inline-flex text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#C45BFA]"
              aria-label="MANSORY CO — Para Criadores"
            >
              <MansoryWordmark tone="light" showMark size="md" />
            </button>
            <p className="font-display text-2xl sm:text-[1.7rem] font-semibold tracking-[-0.03em] leading-[1.2] text-white max-w-sm">
              Criação. Comércio. Crescimento.
            </p>
            <p className="text-sm text-white/70 leading-relaxed max-w-sm">
              Você cria. Sua marca cresce. A operação acompanha.
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => onOpenPlatform('creator')}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-[#A82BEF] px-5 py-2 text-xs font-bold text-white shadow-sm shadow-[#A82BEF]/30 hover:bg-[#70219A] transition-all whitespace-nowrap shrink-0"
              >
                Acessar Plataforma Mansory
              </button>
            </div>
          </div>

          {/* Column 1: Institutional Links */}
          <div className="md:col-span-3 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-white/55">
              Navegação
            </h3>
            <ul className="space-y-2.5 text-sm text-white/75">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('para-creators')}
                  className="hover:text-[#C45BFA] hover:underline decoration-[#C45BFA] underline-offset-4 transition-colors"
                >
                  Para Criadores
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('para-marcas')}
                  className="hover:text-[#C45BFA] hover:underline decoration-[#C45BFA] underline-offset-4 transition-colors"
                >
                  Para Marcas
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('ecossistema')}
                  className="hover:text-[#C45BFA] hover:underline decoration-[#C45BFA] underline-offset-4 transition-colors"
                >
                  Ecossistema
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('sobre')}
                  className="hover:text-[#C45BFA] hover:underline decoration-[#C45BFA] underline-offset-4 transition-colors"
                >
                  Sobre
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('contato')}
                  className="hover:text-[#C45BFA] hover:underline decoration-[#C45BFA] underline-offset-4 transition-colors"
                >
                  Contato
                </button>
              </li>
            </ul>
          </div>

          {/* Column 2: Legal & Configurable Socials */}
          <div className="md:col-span-4 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-white/55">
                Redes & Conformidade
              </h3>
              <button
                type="button"
                onClick={openConfig}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-semibold text-white/80 hover:border-[#C45BFA]/60 hover:text-[#EEDCFA] transition-colors whitespace-nowrap shrink-0"
              >
                <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
                Configurar redes
              </button>
            </div>

            <ul className="space-y-2.5 text-sm text-white/75">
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
                        className="inline-flex items-center gap-1.5 hover:text-[#C45BFA] hover:underline decoration-[#C45BFA] underline-offset-4 transition-colors"
                      >
                        <span>{net.label}</span>
                        <ExternalLink className="h-3.5 w-3.5 opacity-70" aria-hidden="true" />
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={openConfig}
                        className="inline-flex items-center gap-2 text-white/60 hover:text-[#C45BFA] transition-colors"
                      >
                        <span>{net.label}</span>
                        <span className="text-xs text-white/40">· em breve</span>
                      </button>
                    )}
                  </li>
                );
              })}

              <li className="pt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => onNavigate('privacidade')}
                  className="hover:text-[#C45BFA] hover:underline decoration-[#C45BFA] underline-offset-4 transition-colors"
                >
                  Política de Privacidade
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('termos')}
                  className="hover:text-[#C45BFA] hover:underline decoration-[#C45BFA] underline-offset-4 transition-colors"
                >
                  Termos de Uso
                </button>
              </li>
            </ul>

            {notice && (
              <p className="text-xs text-white flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-[#C45BFA]" aria-hidden="true" />
                {notice}
              </p>
            )}
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-white/10 pt-6 text-xs text-white/55 sm:flex-row sm:items-center sm:justify-between">
          <span>© 2026 Mansory. Todos os direitos reservados.</span>
          <span>Operação brasileira especializada em vendas no TikTok Shop.</span>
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
          <div className="w-full max-w-md rounded-3xl border border-[#EEDCFA] bg-white p-6 text-[#111111] shadow-2xl">
            <div className="flex items-center justify-between gap-4 border-b border-[#EEDCFA] pb-4">
              <div>
                <h2 id="social-config-title" className="font-display text-lg font-bold text-[#111111]">
                  Links de Redes Sociais
                </h2>
                <p className="mt-0.5 text-xs text-[#4A4B57]">
                  Informe apenas URLs oficiais da Mansory. Campos vazios permanecem sem link ativo.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setConfigOpen(false)}
                className="rounded-full p-1.5 text-[#6E7080] hover:bg-[#F8F2FC] hover:text-[#70219A]"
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
                    className="block text-xs font-semibold text-[#111111]"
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
                    className="w-full rounded-xl border border-[#EEDCFA] bg-[#F8F2FC]/40 px-3.5 py-2.5 text-sm text-[#111111] placeholder:text-[#6E7080]/70 focus:border-[#A82BEF] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#EEDCFA]"
                  />
                </div>
              ))}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setConfigOpen(false)}
                  className="min-h-[40px] rounded-full border border-[#EEDCFA] bg-white px-4 py-2 text-xs font-semibold text-[#111111] hover:bg-[#F8F2FC] whitespace-nowrap shrink-0"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="min-h-[40px] rounded-full bg-[#A82BEF] px-5 py-2 text-xs font-bold text-white shadow-md shadow-[#A82BEF]/25 hover:bg-[#70219A] whitespace-nowrap shrink-0 transition-all"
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
