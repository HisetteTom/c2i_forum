# Use RustFS for private image storage

Inline Ticket and Comment Images are stored as private RustFS/S3-compatible assets, uploaded through short-lived presigned URLs and served through one-hour signed URLs. Development runs RustFS in Docker Compose; production supplies a configurable RustFS endpoint through encrypted environment configuration, avoiding a local-filesystem fallback.
