import { useState } from 'react';
import { Check, PencilLine, RotateCcw, X } from 'lucide-react';
import { DEFAULT_METRICS, InstitutionalMetricItem } from './mansoryData.ts';
import { MansoryGeometricMark } from './MansoryMark.tsx';

interface InstitutionalMetricsBandProps {
  metrics: InstitutionalMetricItem[];
  onSaveMetrics: (next: InstitutionalMetricItem[]) => void;
}

export function InstitutionalMetricsBand({
  metrics,
  onSaveMetrics,
}: InstitutionalMetricsBandProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<InstitutionalMetricItem[]>(metrics);

  const confirmedMetrics = metrics.filter((m) => m.value.trim().length > 0);

  const openEditor = () => {
    setDraft(metrics);
    setEditing(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveMetrics(
      draft.map((item) => ({
        ...item,
        value: item.value.trim(),
        unit: item.unit?.trim() || undefined,
      })),
    );
    setEditing(false);
  };

  const handleClearAll = () => {
    setDraft(DEFAULT_METRICS);
    onSaveMetrics(DEFAULT_METRICS);
    setEditing(false);
  };

  return (
    <section
      aria-labelledby="mansory-metrics-heading"
      className="relative overflow-hidden rounded-[2rem] border border-[#C45BFA]/30 bg-gradient-to-r from-[#70219A] via-[#A82BEF] to-[#C45BFA] px-6 py-7 text-white shadow-xl shadow-[#70219A]/15 sm:px-9 sm:py-8"
    >
      {/* Subtle lilac ambient glows inside highlight showcase band */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-20 -right-16 h-60 w-60 rounded-full bg-white/15 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 left-12 h-52 w-52 rounded-full bg-[#70219A]/50 blur-3xl"
      />

      <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <h2
            id="mansory-metrics-heading"
            className="text-xs font-bold uppercase tracking-[0.14em] text-[#EEDCFA]"
          >
            Indicadores da operação Mansory
          </h2>
        </div>

        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={editing ? () => setEditing(false) : openEditor}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-white px-4 py-1.5 text-xs font-bold text-[#70219A] hover:bg-[#F8F2FC] transition-colors whitespace-nowrap shrink-0"
          >
            <PencilLine className="h-3.5 w-3.5" aria-hidden="true" />
            {editing ? 'Fechar edição' : 'Editar indicadores'}
          </button>
          <MansoryGeometricMark
            className="hidden sm:block h-7 w-7 shrink-0"
            strokeColor="#FFFFFF"
            accentColor="#EEDCFA"
          />
        </div>
      </div>

      {/* Confirmed metrics display OR transparent unconfirmed state */}
      {!editing && (
        <div className="relative z-10">
          {confirmedMetrics.length > 0 ? (
            <dl
              className={`mt-6 grid gap-6 sm:gap-8 ${
                confirmedMetrics.length === 1
                  ? 'grid-cols-1'
                  : confirmedMetrics.length === 2
                  ? 'grid-cols-1 sm:grid-cols-2'
                  : confirmedMetrics.length === 3
                  ? 'grid-cols-1 sm:grid-cols-3'
                  : confirmedMetrics.length === 4
                  ? 'grid-cols-2 lg:grid-cols-4'
                  : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5'
              }`}
            >
              {confirmedMetrics.map((metric, idx) => (
                <div
                  key={metric.id}
                  className={
                    idx > 0 ? 'sm:border-l sm:border-white/20 sm:pl-6' : ''
                  }
                >
                  <dt className="font-mono text-3xl font-semibold tracking-tight tabular-nums sm:text-4xl lg:text-[2.65rem] leading-none text-white">
                    {metric.prefix && (
                      <span className="mr-1 text-[0.5em] font-medium text-[#EEDCFA]">
                        {metric.prefix}
                      </span>
                    )}
                    {metric.value}
                    {metric.unit && (
                      <span className="ml-1 text-[0.55em] font-medium text-[#EEDCFA]">
                        {metric.unit}
                      </span>
                    )}
                  </dt>
                  <dd className="mt-2 text-sm text-white/85 font-normal">
                    {metric.label}
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
            <div className="mt-5 flex flex-col gap-3 border-t border-white/15 pt-5 sm:flex-row sm:items-end sm:justify-between">
              <div className="max-w-2xl">
                <p className="font-display text-2xl font-semibold tracking-[-0.03em] text-white sm:text-[1.75rem] leading-snug">
                  Transparência em cada etapa da operação.
                </p>
                <p className="mt-1.5 text-sm text-white/85">
                  Publicamos aqui apenas resultados consolidados e auditados da rede — envolvendo
                  criadores ativos, marcas parceiras, vídeos aprovados, campanhas e vendas geradas.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/90 shrink-0">
                <span>Criadores</span>
                <span aria-hidden="true" className="text-[#EEDCFA]">·</span>
                <span>Marcas</span>
                <span aria-hidden="true" className="text-[#EEDCFA]">·</span>
                <span>Vídeos</span>
                <span aria-hidden="true" className="text-[#EEDCFA]">·</span>
                <span>Campanhas</span>
                <span aria-hidden="true" className="text-[#EEDCFA]">·</span>
                <span>Vendas (R$)</span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Editable Metrics Panel */}
      {editing && (
        <form
          onSubmit={handleSave}
          className="relative z-10 mt-5 rounded-2xl border border-white/20 bg-white/10 p-4 sm:p-5 backdrop-blur-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-white/15">
            <p className="text-xs text-white/90">
              Deixe em branco qualquer indicador ainda sem dado confirmado para mantê-lo oculto na
              página pública.
            </p>
            <button
              type="button"
              onClick={handleClearAll}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-white/85 hover:text-[#EEDCFA]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Ocultar todos
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {draft.map((item, idx) => (
              <div key={item.id} className="space-y-1.5">
                <label
                  htmlFor={`metric-${item.id}`}
                  className="block text-xs font-semibold text-white"
                >
                  {item.label}
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    id={`metric-${item.id}`}
                    type="text"
                    value={item.value}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDraft((prev) =>
                        prev.map((m, i) => (i === idx ? { ...m, value: val } : m)),
                      );
                    }}
                    placeholder={item.id === 'gmv' ? 'Ex.: 2,4 mi' : 'Ex.: +350'}
                    className="w-full rounded-xl border border-white/25 bg-white/15 px-3 py-2 font-mono text-sm text-white placeholder:text-white/55 focus:border-white focus:outline-none tabular-nums"
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="mt-5 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-white/30 px-4 py-1.5 text-xs font-semibold text-white hover:bg-white/10 whitespace-nowrap shrink-0"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Cancelar
            </button>
            <button
              type="submit"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-white px-5 py-1.5 text-xs font-bold text-[#70219A] hover:bg-[#F8F2FC] whitespace-nowrap shrink-0"
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              Salvar indicadores
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
