export default function App() {
  return (
    <div className="min-h-screen bg-paper">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-7xl items-baseline gap-3 px-4 py-5 sm:px-6">
          <span className="font-display text-2xl font-semibold tracking-tight text-ink">
            BriefReady
          </span>
          <span className="text-sm text-muted">
            A draft brief before you quote
          </span>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <h1 className="font-display text-3xl font-semibold text-ink">
          Turn one vague request into a clear brief
        </h1>
        <p className="mt-3 max-w-2xl text-muted">
          The rules engine is ready. Paste a client request to separate what is
          confirmed from what is vague or still missing.
        </p>
      </main>
    </div>
  );
}
