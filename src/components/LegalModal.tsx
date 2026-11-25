import { X } from 'lucide-react';

interface LegalModalProps {
  open: boolean;
  onClose: () => void;
}

export function LegalModal({ open, onClose }: LegalModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D0D12]/65 p-4 backdrop-blur-xs">
      <div className="w-full max-w-2xl rounded-3xl border border-[#E2E8F0] bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-6 py-4">
          <h2 className="text-lg font-bold text-[#0F1016]">
            Privacidade (LGPD), Termos de Uso e Conformidade
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-[#6E7080] hover:bg-[#F1F5FA] hover:text-[#0F1016]"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="max-h-[70vh] space-y-5 overflow-y-auto px-6 py-5 text-sm leading-relaxed text-[#4A4B57]">
          <section className="space-y-1.5">
            <h3 className="font-semibold text-[#0F1016]">1. Conformidade com a LGPD</h3>
            <p>
              Coletamos apenas os dados estritamente necessários para verificação de identidade (CPF),
              prevenção contra contas duplicadas e logística de envio de amostras, mediante
              consentimento expresso do titular. Os lançamentos de créditos e premiações são auditáveis
              e protegidos por controle de acesso por perfil.
            </p>
          </section>

          <section className="space-y-1.5">
            <h3 className="font-semibold text-[#0F1016]">2. Regras de Conteúdo Gerado por IA</h3>
            <p>
              Todo vídeo comercial produzido com inteligência artificial deve respeitar as políticas
              de conteúdo sintético e publicidade do TikTok Shop, manter fidelidade às
              características reais do produto e evitar alegações médicas ou financeiras enganosas.
            </p>
          </section>

          <section className="space-y-1.5">
            <h3 className="font-semibold text-[#0F1016]">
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
            <h3 className="font-semibold text-[#0F1016]">4. Antifraude, Pontuação do Criador e Contestações</h3>
            <p>
              Vídeos duplicados (assinatura visual), imagens estáticas sem contexto, autoindicações ou múltiplas
              contas no mesmo IP/dispositivo são encaminhados para revisão humana. A Pontuação do Criador
              (0–1.000) é permanente e nunca pode ser comprada; toda penalização ou infração pode ser
              contestada formalmente no portal.
            </p>
          </section>
        </div>

        <div className="flex justify-end border-t border-[#E2E8F0] px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-[#0F1016] px-5 py-2 text-sm font-semibold text-white hover:bg-[#132652] transition-colors whitespace-nowrap shrink-0"
          >
            Entendi e fechar
          </button>
        </div>
      </div>
    </div>
  );
}
