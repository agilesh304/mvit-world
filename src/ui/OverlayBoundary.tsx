import React from 'react';
import { resetPageScroll, setSheetOpen } from './hudFocus';

interface OverlayBoundaryProps {
  /** which overlay, for the console line */
  name: string;
  /** closes the overlay in the app's own state, so the game carries on as if the player had closed it */
  onError?: () => void;
  /**
   * the Sheet Focus id (ui/hudFocus.ts) of the sheet inside, if it is one: a failure always lets go of it, so the thumb stick and the action
   * slot come back even if the sheet never ran its own cleanup
   */
  sheet?: string;
  /** for an overlay that is always mounted (it hides itself): a new key (a new person, a new window) makes it ready again */
  resetKey?: string | number | null;
  children?: React.ReactNode;
}

/**
 * A safety net around one HUD overlay (a sheet, a card, a window). React 19 unmounts the whole tree when a render, an effect or an effect's
 * cleanup throws with no boundary above it: the 3D campus, the HUD, everything, a blank page until a reload. Here such an error stays inside the
 * overlay: it is logged, the overlay closes (`onError`), and the campus goes on. Keep the boundary mounted while the overlay opens and closes
 * (wrap the condition, not the component), because an error in a closing overlay's cleanup goes to the nearest boundary that is still mounted.
 * It is ready again as soon as the overlay is closed
 */
export class OverlayBoundary extends React.Component<OverlayBoundaryProps, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  componentDidCatch(error: unknown): void {
    console.error(`[overlay] ${this.props.name} failed and was closed; the campus carries on.`, error);
    // first the controls come back (this can never throw), then the app closes the overlay in its own state
    if (this.props.sheet) setSheetOpen(this.props.sheet, false);
    resetPageScroll();
    try {
      this.props.onError?.();
    } catch {
      /* closing is best effort */
    }
  }

  componentDidUpdate(prev: OverlayBoundaryProps): void {
    if (!this.state.failed) return;
    // closed since it failed (nothing left to draw: false, null, an empty list), or moved on to another key: ready for the next time
    const closed = React.Children.toArray(this.props.children).length === 0;
    if (closed || prev.resetKey !== this.props.resetKey) this.setState({ failed: false });
  }

  render(): React.ReactNode {
    return this.state.failed ? null : (this.props.children ?? null);
  }
}
