export const activeNotificationStreams = new Set<() => void>();

export function closeAllNotificationStreams(): void {
  for (const close of activeNotificationStreams) {
    try {
      close();
    } catch {
      // Ignore errors while closing SSE stream
    }
  }
  activeNotificationStreams.clear();
}

export function getActiveNotificationStreamsCount(): number {
  return activeNotificationStreams.size;
}
