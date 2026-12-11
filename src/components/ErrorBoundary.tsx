import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, errorMessage: error.message || 'Unexpected application error' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FBF9F5] text-[#052E1C] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-emerald-900/15 rounded-2xl p-8 shadow-sm">
            <h2 className="text-xl font-bold text-[#052E1C] mb-2">
              حدث خطأ غير متوقع / Application Error
            </h2>
            <p className="text-sm text-[#052E1C]/75 mb-4 break-words font-mono-tabular">
              {this.state.errorMessage}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-lg gloss-emerald text-white text-sm font-semibold cursor-pointer"
            >
              إعادة تحميل الصفحة / Reload
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
