import React from 'react';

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
    let readable = 'Váratlan hiba történt az alkalmazás futása közben.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string };
      if (parsed.error) {
        readable = `Adatbázis jogosultsági vagy kapcsolati hiba: ${parsed.error}`;
      }
    } catch {
      if (error.message) readable = error.message;
    }
    return { hasError: true, message: readable };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#040c1a] text-slate-100 flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl border border-sky-400/25 bg-[#0b1933]/90 p-6 text-center shadow-2xl">
            <h2 className="text-xl font-bold text-sky-200 mb-2">Hoppá, egy kis téli fennakadás történt</h2>
            <p className="text-sm text-slate-300 mb-5 leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-sm transition-colors"
            >
              Oldal újratöltése
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
