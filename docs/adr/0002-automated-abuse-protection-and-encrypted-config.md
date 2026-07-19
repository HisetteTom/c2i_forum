# Use local deterministic abuse protection initially

The MVP uses layered local abuse protection without CAPTCHA: request limits, application checks, duplicate detection, and a deterministic insulting-word/content rule with suspicious activity held for Admin review. Arcjet is explicitly deferred until a later release. Credentials are managed through dotenvx-encrypted environment files when the integration is eventually introduced; plaintext production credentials are never committed.
