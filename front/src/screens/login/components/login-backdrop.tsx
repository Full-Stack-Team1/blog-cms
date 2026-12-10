// Decoration behind the sign-in card: a still, blurred copy of the blog's top bar and post list, so the screen shows
// what signing in opens. It is not the real blog (that needs the blog's state and would leave dead buttons);
// aria-hidden + inert keep it out of reach of clicks, Tab and screen readers.
const POSTS = 6;

export function LoginBackdrop() {
  return (
    <div className="lg-backdrop" aria-hidden inert>
      <div className="lg-bd-bar">
        <span className="lg-bd-logo" />
        <span className="lg-bd-pill" />
        <span className="lg-bd-pill" />
        <span className="lg-bd-pill" />
        <span className="lg-bd-search" />
      </div>
      <div className="lg-bd-list">
        {Array.from({ length: POSTS }, (_, i) => (
          <div className="lg-bd-post" key={i}>
            <span className="lg-bd-thumb" />
            <span className="lg-bd-line" />
            <span className="lg-bd-line lg-bd-line-short" />
          </div>
        ))}
      </div>
    </div>
  );
}
