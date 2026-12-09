import React from 'react';

interface State {
  error: Error | null;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div style={{ padding: 24, background: '#1e1e1e', color: '#f0f0f0', height: '100vh' }}>
          <h2 style={{ color: '#e34850', marginTop: 0 }}>Recoverable Workspace Error</h2>
          <pre style={{ background: '#2c2c2c', padding: 12, borderRadius: 4, overflow: 'auto' }}>
            {this.state.error.message}
          </pre>
          <button className="ps-btn primary" onClick={() => this.setState({ error: null })}>
            Recover Workspace
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
