# Security policy

## Supported versions

This is a single-owner self-hosted project. Security fixes land on the default branch and in the latest release. There is no long-term support for older tags.

## Reporting a vulnerability

Please **do not open a public issue** for a security problem.

Use GitHub's private vulnerability reporting:

1. Go to the repository's **Security** tab.
2. Choose **Report a vulnerability**.
3. Include:
   - A description of the issue and its impact.
   - Steps to reproduce.
   - The affected version or commit.
   - Any suggested fix.

If private reporting is unavailable, contact the maintainers through the repository's listed security contact. Do not include secrets in the first message.

## What to expect

- Acknowledgement as soon as possible.
- An assessment and, when confirmed, a fix and coordinated disclosure.
- Credit in the release notes unless you prefer to stay anonymous.

## Scope

In scope:

- Authentication and session handling.
- The admin API and BFF proxy.
- Webhook signature verification.
- Object-storage key routing and public/private separation.
- Snapshot creation, verification, retention, and export.
- Encryption and key handling.
- Injection, XSS, SSRF, CSRF, and access-control issues.
- Dependency vulnerabilities that affect the running system.

Out of scope:

- Issues that require a compromised owner device or already-leaked credentials.
- Denial of service through unrealistic resource consumption.
- Missing hardening headers with no demonstrated impact.
- Vulnerabilities in third-party services (report those upstream).

## Security model summary

- Passkey-only authentication; no password and no login email.
- Session cookie signed with `SESSION_SECRET`; HttpOnly.
- Owner API token stored as a SHA-256 hash.
- Admin routes require a session or owner token.
- GitHub webhooks require a valid `X-Hub-Signature-256`.
- Private media and repository bundles never enter the public bucket.
- Monthly exports are encrypted with `age` before upload.
- Bundles are verified before upload and before restore.

## Hardening checklist for operators

- Use HTTPS everywhere; WebAuthn requires it outside `localhost`.
- Use unique random values for every secret.
- Limit the GitHub App to `Contents: Read` and `Metadata: Read`.
- Limit storage keys to the two buckets.
- Limit the B2 key to the export bucket.
- Keep the age identity offline and separate from B2 credentials.
- Enable database backups.
- Run restore drills.
- Rotate keys after any suspected exposure.

See [Key rotation](docs/operations/key-rotation.md) and [Disaster recovery](docs/operations/disaster-recovery.md).
