import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let friendly = error.message || 'Erro inesperado ao carregar esta seção.';
    try {
      const parsed = JSON.parse(error.message) as {
        error?: string;
        operationType?: string;
        path?: string;
      };
      if (parsed?.error) {
        friendly = `Permissão ou sincronização do banco (${parsed.operationType || 'operação'} em ${parsed.path || 'coleção'}): ${parsed.error}`;
      }
    } catch {
      // Keep plain error message
    }
    return { hasError: true, message: friendly };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Mansory ErrorBoundary:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F8F2FC] flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#EEDCFA] bg-white p-6 shadow-sm space-y-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F8F2FC] text-[#70219A] border border-[#EEDCFA] shrink-0">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#111111]">
                  Algo precisou ser recarregado
                </h2>
                <p className="text-xs text-[#6E7080]">
                  Seus dados salvos continuam protegidos.
                </p>
              </div>
            </div>
            <p className="rounded-lg border border-[#EEDCFA] bg-[#F8F2FC] p-3 text-xs text-[#70219A] break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.reload();
              }}
              className="inline-flex w-full min-h-[44px] items-center justify-center gap-2 rounded-full bg-[#A82BEF] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#70219A] transition-colors"
            >
              <RotateCcw className="h-4 w-4" />
              Recarregar plataforma
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
