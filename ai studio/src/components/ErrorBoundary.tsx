import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

/** Prevents white-screen crashes in Capacitor/Android WebView if a corrupt file throws during render */
export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred while displaying this view.',
    };
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen w-full bg-light-background text-light-on-background flex items-center justify-center p-6">
        <div className="max-w-sm w-full bg-light-surface border border-light-outline-variant rounded-2xl p-6 text-center flex flex-col gap-3 shadow-sm">
          <h1 className="font-headline text-headline-md text-light-on-surface">
            Something went wrong
          </h1>
          <p className="font-body text-body-sm text-light-on-surface-variant break-words">
            {this.state.message}
          </p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, message: '' })}
            className="mt-2 h-11 px-5 rounded-full bg-light-primary text-light-on-primary font-label text-label-md"
          >
            Try Again
          </button>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="h-10 px-5 rounded-full border border-light-outline-variant text-light-on-surface font-label text-label-sm"
          >
            Reload App
          </button>
        </div>
      </div>
    );
  }
}
