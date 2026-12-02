import { X } from 'lucide-react';

interface LegalModalProps {
  open: boolean;
  onClose: () => void;
}

export function LegalModal({ open, onClose }: LegalModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/65 p-4 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="mansory-legal-title"
        onKeyDown={(e) => {
          if (e.key === 'Escape') onClose();
        }}
        className="w-full max-w-2xl rounded-2xl border border-line bg-surface shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <h2 id="mansory-legal-title" className="text-lg font-bold text-ink">
            Privacidade (LGPD), Termos de Uso e Conformidade
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-faint hover:bg-subtle hover:text-ink"
            aria-label="Fechar"
            autoFocus
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="max-h-[70vh] space-y-5 overflow-y-auto px-6 py-5 text-sm leading-relaxed text-muted">
          <section className="space-y-1.5">
            <h3 className="font-semibold text-ink">1. Conformidade com a LGPD</h3>
            <p>
              Coletamos apenas os dados estritamente necessários para verificação de identidade (CPF),
              prevenção contra contas duplicadas e logística de envio de amostras, mediante
              consentimento expresso do titular. Os lançamentos de créditos e premiações são auditáveis
              e protegidos por controle de acesso por perfil.
            </p>
          </section>

          <section className="space-y-1.5">
            <h3 className="font-semibold text-ink">2. Regras de Conteúdo Gerado por IA</h3>
            <p>
              Todo vídeo comercial produzido com inteligência artificial deve respeitar as políticas
              de conteúdo sintético e publicidade do TikTok Shop, manter fidelidade às
              características reais do produto e evitar alegações médicas ou financeiras enganosas.
            </p>
          </section>

          <section className="space-y-1.5">
            <h3 className="font-semibold text-ink">
              3. Moedas de Criador, Pódio Diário, Carteira de Campanhas e Comissões de Agência
            </h3>
            <p>
              Criadores participam gratuitamente e não solicitam saques via Pix. Vídeos aprovados
              (Nota de Qualidade ≥ 75), transmissões validadas e desafios geram Moedas de Criador (CC) para troca
              exclusiva por cupons, leilão de amostras e resgate de amostras na Central de Recompensas,
              além de premiações diárias automáticas para os criadores que mais postarem vídeos válidos
              no dia (Pódio Diário). A Carteira de Campanhas Mansory mantém saldos de lojistas
              segregados por finalidade sem misturar recursos de recompensas com receita livre da
              agência. Nas Campanhas de Parceiros Afiliados, eventuais divisões de comissão entre
              Lojista, Criador e Agência Mansory ocorrem mediante autorização explícita.
            </p>
          </section>

          <section className="space-y-1.5">
            <h3 className="font-semibold text-ink">4. Antifraude, Pontuação do Criador e Contestações</h3>
            <p>
              Vídeos duplicados (assinatura visual), imagens estáticas sem contexto, autoindicações ou múltiplas
              contas no mesmo IP/dispositivo são encaminhados para revisão humana. A Pontuação do Criador
              (0–1.000) é permanente e nunca pode ser comprada; toda penalização ou infração pode ser
              contestada formalmente no portal.
            </p>
          </section>
        </div>

        <div className="flex justify-end border-t border-line px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-brand px-5 py-2 text-sm font-semibold text-white hover:bg-brand-strong transition-colors whitespace-nowrap shrink-0"
          >
            Entendi e fechar
          </button>
        </div>
      </div>
    </div>
  );
}
