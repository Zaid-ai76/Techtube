"use client";

import { Component, type ReactNode } from "react";

type Props = { children: ReactNode };
type State = { failed: boolean };

export class AppErrorBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return (
        <main className="app-error-page" role="alert" aria-labelledby="app-error-title">
          <div>
            <span className="eyebrow">TECHTUBE · PILOT MODE</span>
            <h1 id="app-error-title">The app hit an unexpected error.</h1>
            <p>Your saved stories remain on this browser. Reload TechTube to try again.</p>
            <button type="button" onClick={() => window.location.reload()}>
              Reload TechTube
            </button>
          </div>
        </main>
      );
    }

    return this.props.children;
  }
}
