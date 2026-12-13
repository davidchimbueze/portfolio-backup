# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project adheres to [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- Documentation set: product tour, architecture, deployment, operations, reuse, and reference.
- Apache-2.0 license, NOTICE, contribution guide, security policy, and code of conduct.
- Generic demo seed (`seed:demo`) for site settings, public projects, and posts.
- Media display controls: fit mode, frame background, and intrinsic dimensions. Home page covers keep their natural proportions.
- Editable hero title and an optional public bio on the About section.
- Repository media picker and a paginated repository list in the admin console.

### Changed

- Root metadata is generated from the public manifest instead of hardcoded identity.
- Admin sidebar owner name and initials come from site settings.
- Public contact email is validated.
- Personal references removed from tests and documentation.

### Removed

- Dead components, unused helpers, duplicate favicon assets, and unused dependencies.
- Generated test and coverage artifacts from the working tree.

## [1.0.0] - 2026-06-01

### Added

- Public portfolio with project case studies, writing, RSS, sitemap, and contact overlay.
- Passkey-only admin console with project import, media library, settings, and publishing.
- GitHub App integration with webhook, poll, and manual sync triggers.
- Verified `git bundle` snapshots with deduplication and retention.
- Restore CLI, restore drill, and encrypted monthly Backblaze B2 export.
- Site notices with per-version dismissal.
- Admin Light, Dark, and System themes and a collapsible sidebar.
