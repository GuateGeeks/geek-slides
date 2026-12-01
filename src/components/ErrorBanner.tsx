export function ErrorBanner({ message }: { message: string | null | undefined }) {
  if (!message) return null;
  return (
    <div role="alert" className="rounded-lg border border-red-700 bg-red-50 p-3 text-red-900">
      <span aria-hidden="true">⚠ </span>
      {message}
    </div>
  );
}
