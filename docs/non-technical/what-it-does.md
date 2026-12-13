# What it does

This project has two parts. Both use one admin console:

1. A personal portfolio website for case studies, notes, and contact details.
2. A GitHub backup system that keeps restorable copies of repositories you select.

One person owns each deployment. The system has no public sign-up, no multi-user roles, and no tenant model. You deploy it and log in with a passkey. All content belongs to you.

## The public site

Visitors can:

- Browse a home page with featured work and selected projects.
- Open a project case study. It has a summary plus problem, approach, and outcome sections, metrics, a gallery, and repository facts.
- Read writing notes and longer articles.
- Subscribe to the RSS feed.
- Open a contact panel with your public email, links, availability, and résumé.
- Dismiss a site-wide notice, if one is enabled.

The contact panel shows information only. It has no form. Visitors use the email link or copy the address.

The public site reads one JSON manifest from object storage through a CDN. When you publish in the admin console, the system regenerates the manifest and asks the web host to refresh its cache.

## The admin console

Log in at `/admin` with a device passkey. From there you can:

| Screen | What you can do |
| --- | --- |
| Overview | View project counts, backup health, and backup volume |
| Repositories | Connect GitHub, import repositories, edit case studies, and run manual backups |
| Writing | Write notes and articles, manage site notices, and edit the writing page header |
| Media | Upload the portrait, résumé, and social preview, and browse project media |
| Site settings | Edit the profile, contact details, availability, search appearance, accent colour, and public layout |
| Backups | Inspect backup history, download a bundle, and prune failed snapshots |

The Site settings screen has three tabs. The Profile tab holds identity, biography, availability, and contact details. The Appearance tab holds the search title, search description, and accent colour. The Layout tab holds the hero copy, home page sections, header navigation, and footer.

Importing a repository from GitHub does not publish it. You choose the visibility, branches, and content. A private repository cannot become public by accident. For projects, the demo seed only changes entries that are already public.

## The backup engine

For each tracked repository, the worker does the following:

1. Detects a change from a webhook, a poll, or a manual sync.
2. Downloads the tracked branches with a read-only GitHub App token.
3. Creates one `git bundle` that contains those branches and tags.
4. Verifies the bundle before it leaves the machine.
5. Uploads it to private object storage and records the snapshot.
6. Keeps the newest five snapshots per repository by default.

The system deduplicates snapshots by the hashes of the tracked branch heads. A poll with no new commits does not create a new backup.

A separate monthly job encrypts the newest snapshot of each repository and uploads it to a private Backblaze B2 bucket. The export folder contains an encrypted catalog, checksums, and restore instructions. Repository names never appear in the export object keys.

## What it does not do

- It does not host your repositories. It backs them up.
- It does not provide a public API for third parties.
- It does not support multiple owners or teams.
- It does not run analytics or advertising scripts.
- It does not publish anything you have not marked public.

## Who it is for

- Developers who want a portfolio they can edit from an admin console.
- Anyone who needs a tested, self-hosted backup of important GitHub repositories.
- People learning how a small full-stack system fits together: Next.js, Fastify, PostgreSQL, object storage, background jobs, and cryptography.

See [Privacy and data](privacy-and-data.md) for where each kind of information lives.
