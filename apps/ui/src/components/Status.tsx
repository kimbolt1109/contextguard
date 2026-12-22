/** Says what is being waited for, to people and to screen readers. */
export function Waiting({ children }: { readonly children: string }) {
  return (
    <p className="notice" role="status">
      {children}
    </p>
  );
}

/** Says what went wrong, and offers another try where that can help. */
export function Problem({
  message,
  onRetry,
}: {
  readonly message: string;
  readonly onRetry?: () => void;
}) {
  return (
    <div className="problem" role="alert">
      <p>{message}</p>
      {onRetry !== undefined && (
        <button className="button" type="button" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}
