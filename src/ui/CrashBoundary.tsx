import React from 'react';
import { showCrash } from './crashBox';

/**
 * The top-level error boundary (main.tsx): a render error anywhere in the game is handed to the Preview crash box (ui/crashBox.ts) instead
 * of unmounting the page in silence. On the live site the box stays off and the page goes empty as before (nothing new is shown there).
 */
export class CrashBoundary extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  componentDidCatch(error: unknown): void {
    showCrash(error);
  }

  render(): React.ReactNode {
    return this.state.failed ? null : this.props.children;
  }
}
