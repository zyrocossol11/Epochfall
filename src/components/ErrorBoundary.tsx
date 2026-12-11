import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || 'Unexpected error occurred.' };
  }

  componentDidCatch(error: Error) {
    console.error('Epochfall ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[#F5F6F8] dark:bg-[#0E1116] text-[#111827] dark:text-[#F1F5F9]">
          <div className="surface-panel rounded-xl max-w-md w-full p-6 space-y-4">
            <h1 className="font-display text-xl font-bold">Epochfall paused unexpectedly</h1>
            <p className="text-sm text-[#525C6A] dark:text-[#8B949E]">
              Your local empire save remains intact. Reload to continue governing.
            </p>
            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="accent-btn px-4 py-2.5 rounded-lg text-sm font-semibold whitespace-nowrap shrink-0"
              >
                Reload Game
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
