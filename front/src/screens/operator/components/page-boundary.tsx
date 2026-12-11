// 아직 블로그 데이터가 없어 화면이 멈추면 그 화면만 '옮기는 중'으로 보여 준다
import { Component, type ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { NavigationSignal } from "../shims/next-navigation";
import { PendingPage } from "./pending-page";

// A copied Op screen that still needs data the blog does not have yet can throw while
// rendering. This keeps the rest of the console usable and says which screen it was (#128).
type Props = { children: ReactNode; source: string; title: string };
type State = { failed: boolean; redirectTo?: string };

export class PageBoundary extends Component<Props, State> {
  state: State = { failed: false };

  // A page calling Next's redirect() lands here too: go where it asked instead of failing.
  static getDerivedStateFromError(error: unknown): State {
    return { failed: true, redirectTo: error instanceof NavigationSignal ? error.href : undefined };
  }

  componentDidCatch(error: unknown) {
    if (error instanceof NavigationSignal) return;
    console.warn(`[operator] ${this.props.source}`, error);
  }

  render() {
    if (this.state.redirectTo) return <Navigate replace to={this.state.redirectTo} />;
    if (this.state.failed) return <PendingPage source={this.props.source} title={this.props.title} />;
    return this.props.children;
  }
}
