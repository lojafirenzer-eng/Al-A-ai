import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  MessageCircle,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import { useCreatorRewardsStore } from '../../state/useCreatorRewardsStore.tsx';
import { CommunityGroupConfig } from '../../state/types.ts';
import { PageHeader } from '../ui/MansoryUI.tsx';
import { CommunityGroupsGrid } from '../creator/CreatorTriageGateView.tsx';
import { formatDateTimeBR, safeHttpHref } from '../../lib/format.ts';

export function AdminCommunityConfigPanel() {
  const { communityConfig, saveCommunityConfig } = useCreatorRewardsStore();

  const [supportWhatsappUrl, setSupportWhatsappUrl] = useState(
    communityConfig.supportWhatsappUrl
  );
  const [supportLabel, setSupportLabel] = useState(communityConfig.supportLabel);
  const [groups, setGroups] = useState<CommunityGroupConfig[]>(communityConfig.groups);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [savedNotice, setSavedNotice] = useState('');

  useEffect(() => {
    setSupportWhatsappUrl(communityConfig.supportWhatsappUrl);
    setSupportLabel(communityConfig.supportLabel);
    setGroups(communityConfig.groups);
  }, [communityConfig]);

  function handleUpdateGroup(
    index: number,
    patch: Partial<CommunityGroupConfig>
  ) {
    setGroups((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item))
    );
    setErrorMsg('');
    setSavedNotice('');
  }

  function handleAddGroup() {
    if (groups.length >= 10) return;
    setGroups((prev) => [
      ...prev,
      {
        id: `grp_${Date.now()}`,
        title: '',
        description: '',
        url: '',
        active: true,
      },
    ]);
    setErrorMsg('');
    setSavedNotice('');
  }

  function handleRemoveGroup(index: number) {
    setGroups((prev) => prev.filter((_, idx) => idx !== index));
    setErrorMsg('');
    setSavedNotice('');
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    setSavedNotice('');

    const missingTitle = groups.some((g) => !g.title.trim());
    if (missingTitle) {
      setErrorMsg('Preencha o nome de todos os grupos antes de salvar (ou remova itens vazios).');
      return;
    }

    setSaving(true);
    try {
      const res = await saveCommunityConfig({
        supportWhatsappUrl,
        supportLabel,
        groups,
      });
      if (!res.ok) {
        setErrorMsg(res.message);
      } else {
        setSavedNotice(res.message);
      }
    } finally {
      setSaving(false);
    }
  }

  const previewConfig = {
    id: 'community' as const,
    supportWhatsappUrl,
    supportLabel: supportLabel || 'Falar com o Suporte no WhatsApp',
    groups: groups.filter((g) => g.title.trim().length > 0),
  };

  const previewSupportHref = safeHttpHref(
    /^\+?[0-9\s()-]{10,18}$/.test(supportWhatsappUrl.trim())
      ? `https://wa.me/${
          supportWhatsappUrl.replace(/\D/g, '').length <= 11
            ? `55${supportWhatsappUrl.replace(/\D/g, '')}`
            : supportWhatsappUrl.replace(/\D/g, '')
        }`
      : supportWhatsappUrl
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Grupos da Comunidade e Suporte WhatsApp"
        description="Configure os links reais exibidos no final do cadastro, na tela de aguardo da triagem, na tela de recusa e na aba Comunidade dos criadores."
        primaryAction={
          <button
            type="button"
            onClick={handleAddGroup}
            disabled={groups.length >= 10}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-ink px-4 text-xs font-semibold text-white hover:bg-brand-strong disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Adicionar grupo ({groups.length}/10)</span>
          </button>
        }
      />

      <form onSubmit={(e) => void handleSave(e)} className="space-y-6">
        {/* SUPPORT WHATSAPP CONFIG */}
        <section className="rounded-2xl border border-line bg-white p-6 space-y-4">
          <div>
            <h2 className="text-base font-bold text-ink">
              Canal de Suporte e Contato no WhatsApp
            </h2>
            <p className="mt-1 text-xs text-muted">
              Exibido na tela inicial de aguardo de aprovação e como botão de atendimento caso um
              cadastro seja recusado na triagem.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label
                htmlFor="admin-support-whatsapp"
                className="block text-xs font-semibold text-ink"
              >
                Link do WhatsApp ou número com DDD
              </label>
              <input
                id="admin-support-whatsapp"
                type="text"
                value={supportWhatsappUrl}
                onChange={(e) => {
                  setSupportWhatsappUrl(e.target.value);
                  setErrorMsg('');
                  setSavedNotice('');
                }}
                placeholder="Ex.: https://wa.me/5511999999999 ou (11) 99999-9999"
                className="mt-1.5 w-full rounded-xl border border-line bg-subtle px-3.5 py-2.5 text-sm text-ink placeholder:text-faint focus:border-ink focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand/20"
              />
            </div>

            <div>
              <label
                htmlFor="admin-support-label"
                className="block text-xs font-semibold text-ink"
              >
                Texto do botão de suporte
              </label>
              <input
                id="admin-support-label"
                type="text"
                value={supportLabel}
                onChange={(e) => {
                  setSupportLabel(e.target.value);
                  setErrorMsg('');
                  setSavedNotice('');
                }}
                maxLength={80}
                placeholder="Falar com o Suporte no WhatsApp"
                className="mt-1.5 w-full rounded-xl border border-line bg-subtle px-3.5 py-2.5 text-sm text-ink placeholder:text-faint focus:border-ink focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand/20"
              />
            </div>
          </div>
        </section>

        {/* COMMUNITY GROUPS LIST */}
        <section className="rounded-2xl border border-line bg-white p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-ink">
                Grupos da Comunidade (Links Reais)
              </h2>
              <p className="mt-0.5 text-xs text-muted">
                Cole o link real de convite do WhatsApp (ex.:{' '}
                <span className="font-mono">https://chat.whatsapp.com/...</span>) em cada grupo
                ativo.
              </p>
            </div>
            {communityConfig.updatedAt && (
              <span className="text-xs text-faint tabular-nums">
                Última atualização: {formatDateTimeBR(communityConfig.updatedAt)}
              </span>
            )}
          </div>

          {groups.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line bg-subtle p-6 text-center space-y-2">
              <p className="text-sm font-semibold text-ink">
                Nenhum grupo cadastrado ainda
              </p>
              <p className="text-xs text-faint">
                Clique em &ldquo;Adicionar grupo&rdquo; para criar os botões da comunidade exibidos aos
                criadores.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-line">
              {groups.map((grp, idx) => (
                <div key={grp.id || idx} className="py-5 first:pt-0 last:pb-0 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs font-semibold text-muted tabular-nums">
                      Grupo {idx + 1}
                    </span>

                    <div className="flex items-center gap-3">
                      <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-ink">
                        <input
                          type="checkbox"
                          checked={grp.active}
                          onChange={(e) =>
                            handleUpdateGroup(idx, { active: e.target.checked })
                          }
                          className="h-4 w-4 rounded border-line-strong accent-ink"
                        />
                        <span>Visível para criadores</span>
                      </label>

                      <button
                        type="button"
                        onClick={() => handleRemoveGroup(idx)}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-full border border-danger/25 bg-white px-3 text-xs font-semibold text-danger hover:bg-danger-soft transition-colors whitespace-nowrap shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Remover</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    <div>
                      <label className="block text-xs font-semibold text-ink">
                        Nome do grupo
                      </label>
                      <input aria-label="Nome do grupo"
                        type="text"
                        value={grp.title}
                        onChange={(e) =>
                          handleUpdateGroup(idx, { title: e.target.value })
                        }
                        maxLength={100}
                        placeholder="Ex.: Avisos Gerais e Triagem"
                        className="mt-1 w-full rounded-xl border border-line bg-subtle px-3.5 py-2 text-sm text-ink focus:border-ink focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand/20"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-ink">
                        Link real de convite (HTTPS)
                      </label>
                      <input aria-label="Link real de convite (HTTPS)"
                        type="text"
                        value={grp.url}
                        onChange={(e) =>
                          handleUpdateGroup(idx, { url: e.target.value })
                        }
                        maxLength={400}
                        placeholder="https://chat.whatsapp.com/..."
                        className="mt-1 w-full rounded-xl border border-line bg-subtle px-3.5 py-2 text-sm text-ink font-mono focus:border-ink focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand/20"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-ink">
                      Descrição curta exibida no botão
                    </label>
                    <input aria-label="Descrição curta exibida no botão"
                      type="text"
                      value={grp.description}
                      onChange={(e) =>
                        handleUpdateGroup(idx, { description: e.target.value })
                      }
                      maxLength={260}
                      placeholder="Ex.: Receba avisos de aprovação, novidades e tire dúvidas com a equipe."
                      className="mt-1 w-full rounded-xl border border-line bg-subtle px-3.5 py-2 text-sm text-ink focus:border-ink focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand/20"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-danger/25 bg-danger-soft px-4 py-3 text-xs font-medium text-danger"
            >
              {errorMsg}
            </div>
          )}

          {savedNotice && (
            <div className="flex items-center gap-2 rounded-xl border border-success/25 bg-success-soft px-4 py-3 text-xs font-medium text-success">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{savedNotice}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-line pt-4">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-ink px-6 text-xs font-semibold text-white hover:bg-brand-strong disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Save className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{saving ? 'Salvando...' : 'Salvar links da comunidade'}</span>
            </button>
          </div>
        </section>
      </form>

      {/* LIVE PREVIEW FOR ADMIN */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-ink">
              Pré-visualização para criadores em triagem
            </h3>
            <p className="text-xs text-faint">
              Assim os botões aparecem no final do cadastro e na tela inicial de aguardo do Criador.
            </p>
          </div>
          {previewSupportHref && (
            <a
              href={previewSupportHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-line bg-white px-4 text-xs font-semibold text-ink hover:bg-subtle whitespace-nowrap shrink-0"
            >
              <MessageCircle className="h-3.5 w-3.5 text-success shrink-0" aria-hidden="true" />
              <span>Testar botão de suporte</span>
              <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
            </a>
          )}
        </div>

        <CommunityGroupsGrid communityConfig={previewConfig} />
      </section>
    </div>
  );
}
