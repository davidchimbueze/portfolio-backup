# Documentation

This is the documentation index for the Portfolio & Project Backup system. The project has one owner per deployment, but the codebase is designed to be reused by anyone.

## Reading paths

### "I want to understand what this is"

1. [What it does](non-technical/what-it-does.md)
2. [Privacy and data](non-technical/privacy-and-data.md)
3. [Glossary](reference/glossary.md)

### "I want to run it on my machine"

1. [Quickstart](getting-started/quickstart.md)
2. [Configuration](getting-started/configuration.md)
3. [Your first project](getting-started/your-first-project.md)

### "I want to deploy it"

1. [Deployment overview](deployment/overview.md)
2. [GitHub App](deployment/github-app.md)
3. [Object storage](deployment/object-storage.md)
4. [API host](deployment/api-host.md)
5. [Web on Vercel](deployment/web-on-vercel.md)

### "I run this in production"

1. [Runbook](operations/runbook.md)
2. [Restore drill](operations/runbook.md#restore-drill)
3. [Disaster recovery](operations/disaster-recovery.md)
4. [Key rotation](operations/key-rotation.md)
5. [Backblaze B2 setup](backblaze-b2-setup.md)

### "I want to reuse or extend it"

1. [Make it yours](reuse/make-it-yours.md)
2. [Extracting the GitHub Backup System](reuse/extract-backup-system.md)
3. [Extending](reuse/extending.md)
4. [API reference](reference/api.md)
5. [CLI reference](reference/cli.md)

## How the docs are organised

| Folder | Audience | Contents |
| --- | --- | --- |
| `non-technical/` | Anyone | Product tour, data ownership, FAQ-style explanations |
| `getting-started/` | New self-hosters | Local setup, environment, first project |
| `architecture/` | Engineers | System design, data model, backup lifecycle |
| `deployment/` | Operators | Host-by-host deployment guides |
| `operations/` | Operators | Runbook, recovery, rotation |
| `reuse/` | Builders | Rebranding, extension points, contribution |
| `reference/` | Everyone | API, CLI, environment, schema, glossary |

## Conventions

- Commands assume the repository root unless stated otherwise.
- On Windows, use `npm.cmd` if PowerShell blocks `npm.ps1`.
- All diagrams use [Mermaid](https://mermaid.js.org/) and render directly on GitHub.
- Environment variables are documented once in [configuration](getting-started/configuration.md) and referenced elsewhere.

## Documentation status

| Area | Status |
| --- | --- |
| Product and data model | Complete |
| Local setup and configuration | Complete |
| Deployment guides | Complete, provider-agnostic |
| Backup and restore operations | Complete |
| API, CLI and schema reference | Complete for the current code |
| Screenshots and demo video | Planned |

If you find a gap, open an issue or a pull request. See [CONTRIBUTING.md](../CONTRIBUTING.md).
