# Your first project

This walkthrough takes a repository from "not in the system" to a published case study.

## Before you start

- The API is running and the GitHub App is installed on the repository.
- The repository is one you own or have read access to.
- You have decided whether the project will be **public** or stay private.

## 1. Import the repository

Open **Admin → Overview**, find the repository in the GitHub list, and choose **Import**.

The importer asks for:

| Field | Meaning |
| --- | --- |
| **Repository** | The GitHub `owner/name` |
| **Title** | Display title; derived from the repository name if left empty |
| **Slug** | URL segment, e.g. `forecasting-pipeline` |
| **Visibility** | `public` or `private` |
| **Tracked branches** | Branches included in each snapshot; usually `main` |
| **Import content** | Pull the README into the case-study body as a starting point |

Importing creates the project, its repository metadata, and (if selected) an initial content draft. It does **not** publish anything.

> A private repository creates a private project. Changing a project to public is an explicit action, and the manifest only includes projects whose publish state is `published`.

## 2. Edit the case study

Open the project from **Admin → Overview** or **Admin → Repositories**.

The editor is organised around the public page:

- **Identity** — title, tagline, summary, category, status, role, team size, dates.
- **Body** — Markdown content.
- **Sections** — problem, approach, architecture, outcome, or custom blocks.
- **Metrics** — short label/value pairs shown as KPI cards.
- **Media** — cover image and gallery; each asset has alt text, caption, role, and order.
- **Repository facts** — language mix, stars, topics, and links pulled from GitHub.

Write for a reader who has 90 seconds. A good structure is:

1. One sentence on the problem.
2. One paragraph on the approach and the trade-off.
3. Evidence: what shipped, what changed, what you measured.
4. A link to the repository only if it is public.

## 3. Add media

Upload images from the project editor. The browser compresses large images before upload; the API normalises anything that slips through. Images used by a published project are copied to the public bucket. Original uploads stay private.

Keep alt text meaningful. It is part of the published manifest and is read by screen readers.

## 4. Choose the featured project

The first project (by sort order) is featured on the home page. Reorder projects in the overview if you want a different hero case study.

## 5. Publish

Press **Publish**. This:

1. Builds the public snapshot for the project.
2. Writes the updated `public-projects.json` manifest to the public bucket.
3. Calls the web app's revalidation endpoint so cached pages refresh.

Open the public page at `/projects/<slug>` to confirm it looks right on a phone and a desktop.

If you change your mind, **Unpublish** removes the project from the manifest. The database record and media remain.

## 6. Back it up

A snapshot is created when:

- GitHub sends a webhook for a tracked branch.
- The poller notices a change (every six hours).
- You press **Sync** on the project.

Open **Admin → Snapshots** to see the history, size, branch heads, and status. A completed snapshot is verified and stored in the private bucket.

## 7. Write something

Open **Admin → Writing**:

- **Note** — a short entry in the writing index.
- **Notice** — a site-wide announcement. Enable **Show as popup** to surface it; visitors can dismiss it, and the dismissal is remembered per notice version.

Publish the post to include it in the manifest and RSS feed.

## Checklist before launch

- [ ] Site settings: name, headline, bio, location, availability, public email.
- [ ] Portrait, résumé, and Open Graph image uploaded.
- [ ] SEO title and description set.
- [ ] Accent colour chosen and checked in Light and Dark console themes.
- [ ] Featured project is the one you want visitors to see first.
- [ ] Contact links work.
- [ ] RSS and sitemap load.
- [ ] At least one restore drill has passed.

Next: [Backup lifecycle](../architecture/backup-lifecycle.md) and [Runbook](../operations/runbook.md).
