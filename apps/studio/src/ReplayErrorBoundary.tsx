import { Component, type ErrorInfo, type ReactNode } from "react";

interface ReplayErrorBoundaryProps {
  children: ReactNode;
}

interface ReplayErrorBoundaryState {
  error: Error | null;
}

export class ReplayErrorBoundary extends Component<
  ReplayErrorBoundaryProps,
  ReplayErrorBoundaryState
> {
  public override state: ReplayErrorBoundaryState = { error: null };

  public static getDerivedStateFromError(error: Error): ReplayErrorBoundaryState {
    return { error };
  }

  public override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("Replay renderer crashed", error, info.componentStack);
  }

  public override render(): ReactNode {
    if (this.state.error !== null) {
      return (
        <div className="replay-error" role="alert">
          <strong>Replay renderer berhenti</strong>
          <span>{this.state.error.message}</span>
        </div>
      );
    }
    return this.props.children;
  }
}
