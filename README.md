# NeuroMisfoldome Atlas Browser v1

A lightweight static browser for querying, filtering, and downloading the versioned NeuroMisfoldome Atlas release table.

## Resource description

NeuroMisfoldome Atlas is a versioned evidence-to-action resource for misfolding-relevant proteins across neurodegeneration.

This browser is the Level 2 user-facing access layer. It allows users to search genes, filter proteins by disease class, Atlas state, recommended action, and cohort status, inspect protein-level summary cards, and download release tables.

## Important note

The browser is not a backend database, live API, or clinical interpretation tool. It is a static viewing layer over the formal NeuroMisfoldome Atlas v1 downloadable release package.

The formal Level 1 package is the official reproducible record.

## Main files

- `index.html`
  Main browser page.

- `style.css`
  Browser styling.

- `app.js`
  Browser logic for CSV loading, searching, filtering, gene-card rendering, and filtered-table download.

- `data/neuromisfoldome_atlas_browser_table_v1.csv`
  Simplified browser-facing table.

- `data/neuromisfoldome_atlas_release_table_v1.csv`
  Formal Atlas v1 release table.

- `data/data_dictionary.csv`
  Data dictionary for browser-facing fields.

## Hosting

This browser is designed for GitHub Pages or an institutional static website.

No backend server, database, login system, or hosted API is required.

## Citation

Please cite the archived NeuroMisfoldome Atlas v1 package and the accompanying manuscript when available.
