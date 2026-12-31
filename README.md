# NeuroMisfoldome Atlas Browser

[Explore the 34-protein release](https://ngchenseng.github.io/neuromisfoldome-atlas-browser/) · [Compare GRN and OPTN](https://ngchenseng.github.io/neuromisfoldome-atlas-browser/?compare=GRN,OPTN) · [Data and provenance](https://ngchenseng.github.io/neuromisfoldome-atlas-browser/#downloads)

The NeuroMisfoldome Atlas summarizes evidence for 34 proteins associated with neurodegeneration. The browser supports research prioritization. It cannot establish pathogenicity, diagnosis or clinical risk.

## What the browser shows

- Search all 25 browser fields and filter by disease, state, recommended action or cohort. The state buttons show counts for the full cohort.
- Choose a protein to review its evidence, the reason for its recommendation and the blinded expert comparison. Compare two or three proteins and optionally restrict the display to differing fields.
- Use Context for GTEx, Allen cell classes, neuronal contrasts, misfolding-related annotations and structural confidence. These overlays were examined after the recommendations were fixed.
- Download the full tables, filtered records, an individual protein or a comparison. Linked external resources can change after the release.

## Reading the evidence profile

Hover over an information icon, focus it with the keyboard or tap it for a definition. Select **Scientific interpretation** for an individual protein. The rule-based explanation uses the existing release action, full-precision decision inputs and evidence flags. Expert disagreements and uncertain majorities are flagged separately.

Biological context and research considerations are AI-assisted text written in advance for this data revision. They use Allen reference cell classes, GTEx regional medians and Atlas evidence summaries. They offer research context only. The browser makes no live AI calls. These notes do not change any scores, rankings or recommendations. The local file `data/protein_interpretations_v1.json` is checked against the release manifest when opened.

## Interactive views

Open **Atlas map** in the explorer or choose **Evidence fingerprint**, **Why this recommendation?**, **View 11 classes** or **Report** in a protein record. Switch between views in the same window. Closing it preserves the explorer selection. Use **Open protein record** to navigate to a different protein.

- **Map** shows the original PCA and priority frontier for all 34 proteins. Frontier medians use the 28 expansion proteins. The cohort-wide priority rank uses separate scores.
- **Evidence** compares seven sources across two or three proteins. Unfilled comparison slots start with examples. Choose a source to see its definition.
- **Cells** shows 11 Allen cell classes in four reference donors. The values are equal-donor means of log₂(pseudobulk CPM + 1). This view provides no disease-specific estimates.
- **Actions** compares two proteins using the decision inputs in this release. Try GRN and OPTN to see different actions within State B.
- **Report** downloads a one-page PDF or the selected browser row as CSV. The report is a static summary of S26a-r1.

The supplementary display file `data/atlas_views_v1.json` uses the Phase 6 coverage matrix, PCA coordinates and frontier plot table together with the reviewed Allen table in `reviewed/8b.csv`. The PDF bundle `data/protein_reports_v1.json` loads on the first PDF request. Both files have checksums in the release metadata.

## Release and interpretation

Atlas v1.0 · Data revision S26a-r1 · Browser 1.4.0

The authoritative [18-field release](data/neuromisfoldome_atlas_release_table_v1.csv) is the reviewed Phase 9 S26a_release.csv. The [25-field browser table](data/neuromisfoldome_atlas_browser_table_v1.csv) rounds scores to three decimals and adds names, annotations and expert comparisons. See the [dictionary](data/data_dictionary.csv), [metadata](data/release_metadata_v1.json) and [change log](CHANGELOG.md). Display labels use C9orf72. Joins normalize gene-symbol case and whitespace.

State describes a cluster. An independent set of rules determines the recommended action. Priority rank is based on the full-precision cohort-wide readiness and opportunity scores. The decision input extract contains the measures relevant to the three actions observed in this release. It is not a general classifier. Evidence completeness measures layers present. The field evidence_layer_nonmissing_count counts populated indicators, including explicit absence.

Stability is the fraction of 1,000 feature bootstrap replicates retaining the original state using fixed centroids. It is distinct from agreement between recommendations and the blinded majority. Two uncertain decisions are excluded from that comparison.

In the annotation download, disorder_region_fraction uses unique annotated residues divided by uniprot_length. The legacy sequence_length describes the separately selected sequence for composition analysis. AlphaFold summaries use model_length. For MAPT the three lengths differ. The expression ZIP contains reviewed analysis tables in reviewed/ alongside the original source summaries in source/. For overlapping statistics use the reviewed tables. Expression directories 8a through 8f and reviewed files 8a.csv through 8f.csv correspond to Figure 8 of the manuscript. Historical column labels and upstream file identifiers within the CSVs retain the original analysis nomenclature for reproducibility.

## Running locally

Run `python -m http.server 8000 --bind 127.0.0.1` from the repository root, then open http://localhost:8000/. Use HTTPS when deploying. Opening index.html directly from disk does not provide the required web origin. No server-side application, external font service or login is required. CSV parsing uses the local Papa Parse library.

Deploy the HTML, scripts, styles, metadata and tables together. Data checksums and asset revisions are coupled. An incomplete deployment can produce a release verification warning.

## Citation and reuse

NeuroMisfoldome Atlas v1.0, data revision S26a-r1, browser 1.4.0 (2026). https://ngchenseng.github.io/neuromisfoldome-atlas-browser/

Original Atlas materials are covered by [CC0 1.0](DATA_LICENSE.md) to the extent that the authors hold the rights. Third-party data retain their own terms. Code is distributed under the [MIT License](LICENSE). See [software notices](THIRD_PARTY_NOTICES.md).
