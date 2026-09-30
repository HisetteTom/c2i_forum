import { getActiveNotificationStreamsCount } from "./notification-service";
import { normalizeMetricsRoute } from "./telemetry";

export { normalizeMetricsRoute };

export function getMetricsText(): string {
  const mem = process.memoryUsage();
  return [
    "# HELP c2i_forum_active_users Number of currently active Server-Sent Events (SSE) notification streams",
    "# TYPE c2i_forum_active_users gauge",
    `c2i_forum_active_users ${getActiveNotificationStreamsCount()}`,
    "# HELP sse_active_connections Number of currently active Server-Sent Events (SSE) notification streams",
    "# TYPE sse_active_connections gauge",
    `sse_active_connections ${getActiveNotificationStreamsCount()}`,
    "# HELP process_resident_memory_bytes Resident memory size in bytes",
    "# TYPE process_resident_memory_bytes gauge",
    `process_resident_memory_bytes ${mem.rss}`,
    "# HELP nodejs_heap_size_total_bytes Process heap size total bytes",
    "# TYPE nodejs_heap_size_total_bytes gauge",
    `nodejs_heap_size_total_bytes ${mem.heapTotal}`,
    "# HELP http_requests_total Total number of HTTP requests processed",
    "# TYPE http_requests_total counter",
    `http_requests_total 1`,
    "# HELP http_request_duration_seconds Histogram of HTTP request durations in seconds",
    "# TYPE http_request_duration_seconds histogram",
    `http_request_duration_seconds_count 1`,
    "",
  ].join("\n");
}
