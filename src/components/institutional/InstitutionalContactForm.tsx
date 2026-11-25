import { useState } from 'react';
import { ArrowRight, CheckCircle2, MessageCircle } from 'lucide-react';
import { InstitutionalLeadRecord } from './mansoryData.ts';

interface InstitutionalContactFormProps {
  initialType?: 'marca' | 'creator';
  onSubmitLead: (lead: InstitutionalLeadRecord) => void;
  onOpenRegistration?: (type: 'creator' | 'marca') => void;
  onEnterPlatform?: (mode: 'creator' | 'seller') => void;
}

export function InstitutionalContactForm({
  initialType = 'marca',
  onSubmitLead,
  onOpenRegistration,
}: InstitutionalContactFormProps) {
  const [leadType, setLeadType] = useState<'marca' | 'creator'>(initialType);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [organizationOrHandle, setOrganizationOrHandle] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2 || !email.includes('@') || whatsapp.replace(/\D/g, '').length < 10) {
      setError('Preencha nome, e-mail válido e WhatsApp com DDD para enviar sua mensagem.');
      return;
    }

    onSubmitLead({
      id: `lead-${Date.now()}`,
      type: leadType,
      name: name.trim(),
      email: email.trim(),
      whatsapp: whatsapp.trim(),
      organizationOrHandle: organizationOrHandle.trim() || 'Não informado',
      focus: leadType === 'creator' ? 'Dúvida de Criador' : 'Atendimento Comercial Marca',
      message: message.trim() || 'Solicitação de contato pelo site institucional.',
      createdAt: new Date().toISOString(),
    });

    setError(null);
    setSubmitted(true);
  };

  return (
    <div className="rounded-[2rem] border border-[#EEDCFA] bg-white p-6 sm:p-8 shadow-sm space-y-6">
      {onOpenRegistration && (
        <div className="rounded-2xl border border-[#EEDCFA] bg-[#F8F2FC] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-xs font-bold uppercase tracking-wider text-[#70219A]">
              Quer criar sua conta?
            </p>
            <p className="text-xs text-[#4A4B57]">
              O cadastro oficial de Criadores e Marcas agora acontece na nossa página exclusiva.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onOpenRegistration('creator')}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#A82BEF] px-4 text-xs font-bold text-white hover:bg-[#70219A] transition-colors"
            >
              Cadastrar Criador
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onOpenRegistration('marca')}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#C45BFA] bg-white px-4 text-xs font-bold text-[#70219A] hover:bg-[#F8F2FC] transition-colors"
            >
              Cadastrar Marca
            </button>
          </div>
        </div>
      )}

      {submitted ? (
        <div className="rounded-2xl border border-[#EEDCFA] bg-[#F8F2FC]/60 p-6 text-center space-y-3">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-[#A82BEF] border border-[#EEDCFA]">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <h3 className="font-display text-xl font-bold text-[#111111]">Mensagem enviada!</h3>
          <p className="text-sm text-[#4A4B57]">
            Nossa equipe recebeu seu contato e responderá pelo WhatsApp ou e-mail informado.
          </p>
          <button
            type="button"
            onClick={() => {
              setSubmitted(false);
              setMessage('');
            }}
            className="inline-flex min-h-[40px] items-center justify-center rounded-full border border-[#EEDCFA] bg-white px-5 text-xs font-semibold text-[#111111] hover:bg-[#F8F2FC]"
          >
            Enviar outra mensagem
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#70219A]">
            <MessageCircle className="h-4 w-4 text-[#A82BEF]" />
            <span>Falar com o atendimento</span>
          </div>

          <div className="grid grid-cols-2 rounded-full border border-[#EEDCFA] bg-[#F8F2FC] p-1">
            <button
              type="button"
              onClick={() => setLeadType('marca')}
              className={`min-h-[38px] rounded-full text-xs font-semibold transition-all ${
                leadType === 'marca'
                  ? 'bg-[#A82BEF] text-white shadow-xs'
                  : 'text-[#4A4B57] hover:text-[#111111]'
              }`}
            >
              Sou Marca / Loja
            </button>
            <button
              type="button"
              onClick={() => setLeadType('creator')}
              className={`min-h-[38px] rounded-full text-xs font-semibold transition-all ${
                leadType === 'creator'
                  ? 'bg-[#A82BEF] text-white shadow-xs'
                  : 'text-[#4A4B57] hover:text-[#111111]'
              }`}
            >
              Sou Criador
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1">
              <label htmlFor="ct-name" className="block text-xs font-semibold text-[#111111]">
                Nome completo
              </label>
              <input
                id="ct-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Seu nome"
                className="h-11 w-full rounded-xl border border-[#EEDCFA] bg-white px-3.5 text-sm text-[#111111] focus:border-[#A82BEF] focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="ct-email" className="block text-xs font-semibold text-[#111111]">
                E-mail
              </label>
              <input
                id="ct-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="voce@exemplo.com"
                className="h-11 w-full rounded-xl border border-[#EEDCFA] bg-white px-3.5 text-sm text-[#111111] focus:border-[#A82BEF] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1">
              <label htmlFor="ct-whatsapp" className="block text-xs font-semibold text-[#111111]">
                WhatsApp
              </label>
              <input
                id="ct-whatsapp"
                type="tel"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="(11) 99999-9999"
                className="h-11 w-full rounded-xl border border-[#EEDCFA] bg-white px-3.5 text-sm text-[#111111] focus:border-[#A82BEF] focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="ct-org" className="block text-xs font-semibold text-[#111111]">
                {leadType === 'marca' ? 'Nome da marca ou loja' : 'Seu @ no TikTok'}
              </label>
              <input
                id="ct-org"
                type="text"
                value={organizationOrHandle}
                onChange={(e) => setOrganizationOrHandle(e.target.value)}
                placeholder={leadType === 'marca' ? 'Ex: Sua Loja' : '@seuperfil'}
                className="h-11 w-full rounded-xl border border-[#EEDCFA] bg-white px-3.5 text-sm text-[#111111] focus:border-[#A82BEF] focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="ct-msg" className="block text-xs font-semibold text-[#111111]">
              Mensagem
            </label>
            <textarea
              id="ct-msg"
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Como podemos ajudar?"
              className="w-full rounded-xl border border-[#EEDCFA] bg-white px-3.5 py-2.5 text-sm text-[#111111] focus:border-[#A82BEF] focus:outline-none"
            />
          </div>

          {error && <p className="text-xs font-medium text-rose-600">{error}</p>}

          <button
            type="submit"
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#A82BEF] px-5 text-xs font-bold text-white shadow-sm shadow-[#A82BEF]/25 hover:bg-[#70219A] transition-colors"
          >
            Enviar mensagem
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </form>
      )}
    </div>
  );
}
