import { Component, type ErrorInfo, type ReactNode } from 'react';
import { EpaStripe } from './BrandMark';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    let displayMessage =
      'Ocurrió un error inesperado al conectar con el servicio. Recarga la página e intenta nuevamente.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string; operationType?: string };
      if (parsed && parsed.error) {
        if (parsed.error.includes('Missing or insufficient permissions')) {
          displayMessage =
            'Tu cuenta institucional no tiene permisos para realizar esta acción. Contacta a una Encargada EPA.';
        } else if (parsed.error.includes('Quota exceeded')) {
          displayMessage =
            'Se alcanzó la cuota diaria gratuita de la base de datos. Intenta nuevamente mañana.';
        }
      }
    } catch {
      // Use fallback message
    }
    return { hasError: true, message: displayMessage };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('ErrorBoundary caught an error:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex flex-col bg-slate-100 text-slate-900">
          <EpaStripe />
          <main className="flex-1 flex items-center justify-center p-6">
            <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-sm space-y-4">
              <h1 className="text-lg font-bold text-slate-900">
                No pudimos completar la operación
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed">{this.state.message}</p>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition cursor-pointer"
              >
                Recargar aplicación
              </button>
            </div>
          </main>
        </div>
      );
    }

    return this.props.children;
  }
}
