export function PrivacyNote() {
  return (
    <aside
      className="rounded-lg border border-line bg-raised px-3 py-2 text-sm text-muted lg:max-w-sm"
      aria-label="Privacy"
    >
      <strong className="font-semibold text-ink">Private by default.</strong>{' '}
      Your request is processed in this session and not stored.
    </aside>
  );
}
