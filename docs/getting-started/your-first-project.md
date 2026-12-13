# Your first project

This walkthrough takes a repository from outside the system to a published case study.

## Before you start

- The API is running and the GitHub App is installed on the repository.
- The repository is one that you own or can read.
- You have decided whether the project will be **public** or stay private.

## 1. Import the repository

Open **Admin > Repositories**. Find the repository in the import list. Choose an import mode from the table, then select **Import**.

| Field | Meaning |
| --- | --- |
| **Repository** | The GitHub `owner/name` |
| **Import mode** | **Showcase** reads the README, stack, languages, and images. **Backup only** records the repository and backs up the default branch. |

The importer derives the title and slug from the repository name. It creates the project as private and adds the repository metadata. A Showcase import also creates an initial content draft.

Importing does not publish anything.

> All imports start private. Changing a project to public is an explicit action. The manifest only includes projects whose publish state is `published`.

## 2. Edit the case study

Open the project from **Admin > Repositories**.

The editor is organised around the public page:

- **Identity**: title, tagline, summary, category, status, role, team size, dates.
- **Body**: Markdown content.
- **Sections**: problem, approach, architecture, outcome, or custom blocks.
- **Metrics**: short label and value pairs shown as KPI cards.
- **Media**: cover image and gallery. Each asset has alt text, caption, role, and order.
- **Repository facts**: language mix, stars, topics, and links pulled from GitHub.

Use a structure that a reader can follow quickly:

1. One sentence on the problem.
2. One paragraph on the approach and the trade-off.
3. Evidence: what shipped, what changed, and what you measured.
4. A link to the repository if it is public.

## 3. Add media

Upload images from the project editor. The browser compresses large images before upload. The API normalises any image that passes through. Images used by a published project are copied to the public bucket. Original uploads stay private.

Keep alt text meaningful. It is part of the published manifest and screen readers use it.

## 4. Choose the featured project

Select **Featured in Selected Work** in the project editor. The home page uses the featured project. If no project is featured, the first project by sort order is used.

## 5. Publish

Press **Publish**. The API:

1. Builds the public snapshot for the project.
2. Writes the updated `public-projects.json` manifest to the public bucket.
3. Calls the web app revalidation endpoint so cached pages refresh.

Open the public page at `/projects/<slug>` and confirm that it looks right on a phone and a desktop.

If you change your mind, **Unpublish** removes the project from the manifest. The database record and media remain.

## 6. Back it up

The API creates a snapshot when:

- GitHub sends a webhook for a tracked branch.
- The poller notices a change every six hours.
- You press **Sync** on the project.

Open **Admin > Backups** to see the history, size, branch heads, and status. The API verifies each completed snapshot and stores it in the private bucket.

## 7. Write something

Open **Admin > Writing**:

- **Note**: a short entry in the writing index.
- **Notice**: a site-wide announcement. Enable **Show as popup** to show it. Visitors can dismiss it, and the dismissal is remembered per notice version.

Publish the post to include it in the manifest and RSS feed.

## Checklist before launch

- [ ] Site settings > Profile: name, headline, bio, location, availability, public email.
- [ ] Media: portrait, résumé, and social preview uploaded.
- [ ] Site settings > Appearance: SEO title, SEO description, and accent colour set.
- [ ] Site settings > Layout: hero copy, section order, navigation, and footer checked.
- [ ] Featured project is the one you want visitors to see first.
- [ ] Contact links work.
- [ ] RSS and sitemap load.
- [ ] At least one restore drill has passed.

Next: [Backup lifecycle](../architecture/backup-lifecycle.md) and [Runbook](../operations/runbook.md).
