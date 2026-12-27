export const throwIfAborted = (signal?: AbortSignal): void => {
  if (signal?.aborted) throw new DOMException("The operation was aborted.", "AbortError");
};

// Always observe the original work, including a late rejection from an async onclone.
// Only cancel work owned by this render, never a caller's shared cache or callback.
export const waitWithAbort = <T>(
  work: Promise<T>,
  signal?: AbortSignal,
  cancel?: () => void,
): Promise<T> => {
  if (!signal) return work;
  return new Promise<T>((resolve, reject) => {
    const cleanup = () => signal.removeEventListener("abort", abort);
    const abort = () => {
      cleanup();
      reject(new DOMException("The operation was aborted.", "AbortError"));
      cancel?.();
    };
    work.then(
      (value) => {
        cleanup();
        resolve(value);
      },
      (error) => {
        cleanup();
        reject(error);
      },
    );
    if (signal.aborted) abort();
    else signal.addEventListener("abort", abort);
  });
};
