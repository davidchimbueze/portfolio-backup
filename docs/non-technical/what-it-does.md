# What it does

This project is two products that share one admin console:

1. A **personal portfolio website** for case studies, notes, and contact details.
2. A **GitHub backup system** that keeps restorable copies of repositories you select.

Both are owned by a single person per deployment. There are no public sign-ups, no multi-user roles, and no tenant model. You deploy it, you log in with a passkey, and everything you see belongs to you.

## The public site

Visitors can:

- Browse a home page with featured work and selected projects.
- Open a project case study with a summary, problem/approach/outcome sections, metrics, a gallery, and repository facts.
- Read writing notes and longer articles.
- Subscribe to the RSS feed.
- Open a contact panel with your public email, links, availability, and résumé.
- Dismiss a site-wide notice, if one is enabled.

The public site is fast because it reads a single JSON manifest from object storage through a CDN. Publishing in the console regenerates that manifest and asks the web host to refresh its cache.

## The admin console

Log in at `/admin` with a device passkey. From there you can:

| Screen | What you can do |
| --- | --- |
| **Overview** | See project counts, backup health, and import repositories from GitHub |
| **Repository** | Edit a case study, sections, metrics, media, branches, and publish state |
| **Writing** | Write notes and articles, publish/unpublish them, and enable a site notice |
| **Media** | Browse uploaded assets and see where they are used |
| **Snapshots** | Inspect backup history, download a bundle, prune old snapshots |
| **Settings** | Edit identity, contact details, availability, SEO, accent colour, portrait and résumé |

Importing a repository from GitHub does **not** publish it. You choose visibility, branches, and content explicitly. A private repository can never become public by accident; the demo seed also only touches projects that are already public.

## The backup engine

For every tracked repository the worker:

1. Detects a change (webhook, poll, or manual sync).
2. Downloads the tracked branches with a read-only GitHub App token.
3. Creates one `git bundle` containing those branches and tags.
4. Verifies the bundle before it leaves the machine.
5. Uploads it to private object storage and records the snapshot.
6. Keeps the newest five snapshots per repository by default.

Snapshots are deduplicated by the hashes of the tracked branch heads, so a poll with no new commits does not create a new backup.

A separate monthly job encrypts the newest snapshot of each repository and uploads it to a private Backblaze B2 bucket. The export folder contains an encrypted catalog, checksums, and restore instructions. Repository names never appear in the object keys.

## What it deliberately does not do

- It does not host your repositories. It backs them up.
- It does not provide a public API for third parties.
- It does not support multiple owners or teams.
- It does not run analytics or advertising scripts.
- It does not publish anything you have not marked public.

## Who it is for

- A developer who wants a portfolio that is not a static theme.
- Anyone who wants a tested, self-hosted backup of important GitHub repositories.
- People learning how a small full-stack system fits together: Next.js, Fastify, PostgreSQL, object storage, background jobs, and cryptography.

See [Privacy and data](privacy-and-data.md) for where each kind of information lives.
