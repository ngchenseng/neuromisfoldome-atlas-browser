# NeuroMisfoldome Atlas Browser v1

A lightweight static companion interface for querying, filtering,
comparing, and downloading the versioned NeuroMisfoldome Atlas v1
release table.

## Public access

- Public browser: https://ngchenseng.github.io/neuromisfoldome-atlas-browser/
- Source repository: https://github.com/ngchenseng/neuromisfoldome-atlas-browser
- Browser version: 1.0.0
- Public release date: 2026-07-11

## Resource description

NeuroMisfoldome Atlas is a versioned evidence-to-action resource for
misfolding-relevant proteins across neurodegeneration. It organizes
proteins by evidence architecture, comparative state, experimental
priority, assay coverage, refined misfolding-feature annotations, and
expert-consensus comparison.

The browser is the Level 2 user-facing access layer. The formal
downloadable Level 1 Atlas package remains the authoritative citable
and reproducible release record.

## Browser capabilities

The browser supports:

- search across all 25 browser-facing fields
- filtering by disease class, Atlas state, recommended action, and
  cohort status
- protein-level gene cards
- evidence-profile visualization
- accessible data-dictionary definitions
- comparison of two or three proteins
- show-only-differences comparison mode
- shareable protein, comparison, and filtered-view URLs
- filtered, single-protein, and comparison CSV downloads
- direct access to release tables and supporting annotations

## Atlas scope

The Atlas prioritizes evidence architecture and experimental
actionability. It is not a pathogenicity classifier, diagnostic tool,
or substitute for clinical variant interpretation.

Links to UniProt, ClinVar, AlphaFold, and PubMed query current external
resources. Those resources may contain information updated after the
frozen Atlas v1 release.

## Architecture

This is a fully static browser built from HTML, CSS, JavaScript, CSV,
and JSON files. It requires no backend database, hosted API, login, or
server-side application.

Version-pinned copies of jQuery, DataTables, and Papa Parse are stored
under `assets/vendor/`.

## Citation

Formal archived dataset DOI and manuscript citation will be added
after archival deposition and publication.

Provisional browser citation:

> NeuroMisfoldome Atlas Browser v1.0.0 (2026).
> https://ngchenseng.github.io/neuromisfoldome-atlas-browser/

## Licensing

The NeuroMisfoldome Atlas is a mixed scientific resource comprising Atlas-generated data, supporting metadata, and browser software.

Software and source code developed for the NeuroMisfoldome Atlas Browser are released under the [MIT License](LICENSE).

Original NeuroMisfoldome Atlas-generated data, metadata, classifications, scores, rankings, and release outputs for which the Atlas authors hold the necessary rights are made available under the [Creative Commons CC0 1.0 Universal Public Domain Dedication](DATA_LICENSE.md).

Third-party data and source-derived content remain subject to the licenses, terms of use, attribution requirements, and other conditions of their respective source providers. The CC0 dedication does not override those conditions.

See [DATA_LICENSE.md](DATA_LICENSE.md) for the scope of the data license and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for third-party software notices.

<!-- Step 3H.4B expression overlay -->
## Human neural-expression context
Gene Cards include an independent human neural-expression overlay derived from GTEx v10 regional profiles, donor-balanced Allen Human Whole-Brain cell-class profiles, integrated neural-context specificity, and prespecified disease-relevant neuronal contrasts. Expression variables do not contribute to Atlas state, recommended action, readiness, opportunity, or priority. Disease-specific contrasts are presented as contextual baseline transcript measurements and do not establish pathogenicity, causality, or selective vulnerability.\n\n<!-- Step 3H.4D versioning -->
## Versioning
The scientific Atlas release remains **v1.0**. The browser interface is **v1.1.0**, reflecting the addition of independent human neural-expression context without changing Atlas states, recommended actions, priority, readiness or opportunity assignments.
