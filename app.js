const DATA_PATH =
  "data/neuromisfoldome_atlas_browser_table_v1.csv";

const DICTIONARY_PATH =
  "data/data_dictionary.csv";

const METADATA_PATH =
  "data/release_metadata_v1.json";

const EXPRESSION_CONTEXT_PATH =
  "data/expression/neural_expression_context_v1.csv";

const DISEASE_CONTEXT_PATH =
  "data/expression/disease_neuronal_context_v1.csv";

let atlasRows = [];
let atlasTable = null;
let atlasByGene = new Map();
let dictionaryMap = new Map();
let allBrowserColumns = [];
let releaseMetadata = {};
let expressionByGene = new Map();
let diseaseContextByGene = new Map();

let suppressFilterURLUpdate = false;

const filterURLParameters = {
  search: "q",
  disease: "disease",
  state: "state",
  action: "action",
  cohort: "cohort"
};

const visibleColumns = [
  "Gene",
  "Full protein name",
  "Disease class",
  "Cohort status",
  "Atlas state",
  "Recommended action",
  "Priority rank",
  "Readiness",
  "Opportunity",
  "Evidence completeness",
  "Assay support",
  "Assay gap",
  "Misfolding-feature burden",
  "Expert consensus action",
  "Atlas-expert match"
];


const comparisonSelectIds = [
  "compareProtein1",
  "compareProtein2",
  "compareProtein3"
];

const comparisonMatrixFields = [
  "Disease class",
  "Cohort status",
  "Atlas state",
  "Recommended action",
  "Priority rank",
  "Dominant limitation",
  "Readiness",
  "Opportunity",
  "Evidence completeness",
  "Clinical anchoring",
  "Population representation",
  "Assay support",
  "Assay gap",
  "Bootstrap stability",
  "Misfolding-feature burden",
  "Misfolding-feature burden label",
  "Disorder",
  "Low-complexity/bias",
  "Composition proxy",
  "Specific keyword",
  "Aggregation/inclusion descriptive",
  "Expert consensus action",
  "Atlas-expert match"
];

const comparisonProfileFields = [
  "Evidence completeness",
  "Clinical anchoring",
  "Population representation",
  "Assay support",
  "Assay gap",
  "Readiness",
  "Opportunity",
  "Bootstrap stability"
];

let activeComparisonGenes = [];

function escapeHTML(text) {
  return String(text ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function value(row, key, fallback = "Not available") {
  const v = row?.[key];

  if (
    v === undefined ||
    v === null ||
    String(v).trim() === ""
  ) {
    return fallback;
  }

  return String(v);
}

function numericValue(row, key) {
  const v = Number(row?.[key]);

  if (Number.isFinite(v)) {
    return v;
  }

  return null;
}

function formatNumber(row, key, digits = 3) {
  const v = numericValue(row, key);

  if (v === null) {
    return "Not available";
  }

  return v.toFixed(digits);
}

function formatRank(row) {
  const v = numericValue(row, "Priority rank");

  if (v === null) {
    return "Not available";
  }

  return String(Math.trunc(v));
}

function clamp01(v) {
  if (!Number.isFinite(v)) {
    return 0;
  }

  return Math.min(1, Math.max(0, v));
}

function uniqueSorted(rows, key) {
  return [
    ...new Set(
      rows
        .map(row => value(row, key, ""))
        .filter(Boolean)
    )
  ].sort((a, b) => a.localeCompare(b));
}

function countBy(rows, key) {
  const counts = new Map();

  rows.forEach(row => {
    const label = value(row, key, "Not available");

    counts.set(
      label,
      (counts.get(label) || 0) + 1
    );
  });

  return [...counts.entries()].sort(
    (a, b) =>
      b[1] - a[1] ||
      a[0].localeCompare(b[0])
  );
}

function parseCSV(path) {
  return new Promise((resolve, reject) => {
    Papa.parse(path, {
      download: true,
      header: true,
      skipEmptyLines: true,

      complete: results => {
        if (results.errors?.length) {
          console.warn(
            `CSV parser warnings for ${path}:`,
            results.errors
          );
        }

        resolve(results.data);
      },

      error: error => {
        reject(
          new Error(
            `Could not load ${path}: `
            + `${error?.message || error}`
          )
        );
      }
    });
  });
}

async function loadJSON(path) {
  const response = await fetch(
    path,
    { cache: "no-store" }
  );

  if (!response.ok) {
    throw new Error(
      `Could not load ${path}`
    );
  }

  return response.json();
}


function setLoadingStatus(
  message,
  statusClass = ""
) {
  const element =
    document.getElementById(
      "browserLoadingStatus"
    );

  if (!element) {
    return;
  }

  element.textContent = message;

  element.classList.remove(
    "success",
    "error"
  );

  if (statusClass) {
    element.classList.add(
      statusClass
    );
  }
}

function atlasStateClass(stateText) {
  const text =
    String(stateText).toLowerCase();

  if (
    text.includes("state a")
    || text.includes("discovery-first")
  ) {
    return "state-label-a";
  }

  if (
    text.includes("state b")
    || text.includes("assay-build")
  ) {
    return "state-label-b";
  }

  if (
    text.includes("state c")
    || text.includes("reference-linked")
  ) {
    return "state-label-c";
  }

  return "state-label-neutral";
}

function atlasActionClass(actionText) {
  const text =
    String(actionText).toLowerCase();

  if (text.includes("discovery")) {
    return "action-label-discovery";
  }

  if (
    text.includes("build")
    || text.includes("assay coverage")
  ) {
    return "action-label-build";
  }

  if (
    text.includes("monitor")
    || text.includes("update")
  ) {
    return "action-label-monitor";
  }

  return "action-label-neutral";
}

function searchIndexForRow(row) {
  return allBrowserColumns
    .map(
      column =>
        value(row, column, "")
    )
    .join(" ");
}

function tableCellHTML(row, column) {
  const text =
    value(row, column);

  if (column === "Atlas state") {
    return `
      <span
        class="atlas-label ${atlasStateClass(text)}"
      >
        ${escapeHTML(text)}
      </span>
    `;
  }

  if (column === "Recommended action") {
    return `
      <span
        class="atlas-label ${atlasActionClass(text)}"
      >
        ${escapeHTML(text)}
      </span>
    `;
  }

  return escapeHTML(text);
}


function showToast(message) {
  let toast = document.getElementById(
    "browserToast"
  );

  if (!toast) {
    toast = document.createElement("div");
    toast.id = "browserToast";
    toast.className = "toast";
    toast.setAttribute("role", "status");
    document.body.appendChild(toast);
  }

  toast.textContent = message;
  toast.classList.add("show");

  setTimeout(
    () => toast.classList.remove("show"),
    2200
  );
}

function populateFilter(selectId, rows, key) {
  const select = document.getElementById(
    selectId
  );

  uniqueSorted(rows, key).forEach(v => {
    const option =
      document.createElement("option");

    option.value = v;
    option.textContent = v;

    select.appendChild(option);
  });
}

function renderBarList(
  containerId,
  entries,
  total
) {
  const container =
    document.getElementById(containerId);

  container.innerHTML = entries
    .map(([label, count]) => {
      const pct =
        total > 0
          ? (count / total) * 100
          : 0;

      return `
        <div class="bar-item">
          <div class="bar-item-header">
            <span>${escapeHTML(label)}</span>
            <strong>${count}</strong>
          </div>

          <div
            class="bar-track"
            aria-label="${escapeHTML(label)} ${count} of ${total}"
          >
            <div
              class="bar-fill"
              style="width:${pct.toFixed(1)}%"
            ></div>
          </div>
        </div>
      `;
    })
    .join("");
}

function renderOverview(rows) {
  renderBarList(
    "overviewStates",
    countBy(rows, "Atlas state"),
    rows.length
  );

  renderBarList(
    "overviewActions",
    countBy(rows, "Recommended action"),
    rows.length
  );

  renderBarList(
    "overviewDiseases",
    countBy(rows, "Disease class"),
    rows.length
  );
}

function stabilityCategory(row) {
  const v = numericValue(
    row,
    "Bootstrap stability"
  );

  if (v === null) {
    return {
      label: "Stability not available",
      css: "neutral"
    };
  }

  if (v >= 0.90) {
    return {
      label: `High stability | ${v.toFixed(2)}`,
      css: "match"
    };
  }

  if (v >= 0.70) {
    return {
      label: `Moderate stability | ${v.toFixed(2)}`,
      css: "neutral"
    };
  }

  return {
    label: `Boundary assignment | ${v.toFixed(2)}`,
    css: "boundary"
  };
}

function matchBadgeClass(text) {
  const s = String(text).toLowerCase();

  if (s === "match") {
    return "match";
  }

  if (s === "mismatch") {
    return "mismatch";
  }

  return "neutral";
}

function infoLabel(field) {
  return `
    ${escapeHTML(field)}

    <button
      type="button"
      class="info-dot"
      data-field="${escapeHTML(field)}"
      aria-label="Show definition for ${escapeHTML(field)}"
      aria-expanded="false"
    >
      i
    </button>
  `;
}


let activeInfoButton = null;
let infoTooltipPinned = false;

function ensureInfoTooltip() {
  let tooltip =
    document.getElementById("atlasInfoTooltip");

  if (!tooltip) {
    tooltip = document.createElement("div");
    tooltip.id = "atlasInfoTooltip";
    tooltip.className = "info-tooltip";
    tooltip.setAttribute("role", "tooltip");
    tooltip.setAttribute("aria-hidden", "true");

    document.body.appendChild(tooltip);
  }

  return tooltip;
}

function positionInfoTooltip(button, tooltip) {
  const buttonRect =
    button.getBoundingClientRect();

  const gap = 10;
  const pageMargin = 12;

  const tooltipWidth =
    tooltip.offsetWidth;

  const tooltipHeight =
    tooltip.offsetHeight;

  let left =
    buttonRect.left
    + buttonRect.width / 2
    - tooltipWidth / 2;

  left = Math.max(
    pageMargin,
    Math.min(
      left,
      window.innerWidth
      - tooltipWidth
      - pageMargin
    )
  );

  let top =
    buttonRect.bottom + gap;

  if (
    top + tooltipHeight
    > window.innerHeight - pageMargin
  ) {
    top =
      buttonRect.top
      - tooltipHeight
      - gap;
  }

  top = Math.max(pageMargin, top);

  tooltip.style.left = `${left}px`;
  tooltip.style.top = `${top}px`;
}

function showInfoTooltip(
  button,
  options = {}
) {
  const field =
    button.dataset.field;

  const info =
    dictionaryMap.get(field);

  const description =
    info?.description
    || "Definition available in the data dictionary.";

  const source =
    info?.source
    || "NeuroMisfoldome Atlas data dictionary";

  const tooltip =
    ensureInfoTooltip();

  if (
    activeInfoButton
    && activeInfoButton !== button
  ) {
    activeInfoButton.setAttribute(
      "aria-expanded",
      "false"
    );

    activeInfoButton.removeAttribute(
      "aria-describedby"
    );
  }

  tooltip.innerHTML = `
    <strong>
      ${escapeHTML(field)}
    </strong>

    <span class="tooltip-description">
      ${escapeHTML(description)}
    </span>

    <span class="tooltip-source">
      Source: ${escapeHTML(source)}
    </span>
  `;

  tooltip.classList.add("show");
  tooltip.setAttribute("aria-hidden", "false");

  button.setAttribute(
    "aria-expanded",
    "true"
  );

  button.setAttribute(
    "aria-describedby",
    tooltip.id
  );

  activeInfoButton = button;
  infoTooltipPinned =
    options.pinned === true;

  positionInfoTooltip(
    button,
    tooltip
  );
}

function hideInfoTooltip(force = false) {
  if (
    infoTooltipPinned
    && !force
  ) {
    return;
  }

  const tooltip =
    document.getElementById(
      "atlasInfoTooltip"
    );

  if (tooltip) {
    tooltip.classList.remove("show");
    tooltip.setAttribute(
      "aria-hidden",
      "true"
    );
  }

  if (activeInfoButton) {
    activeInfoButton.setAttribute(
      "aria-expanded",
      "false"
    );

    activeInfoButton.removeAttribute(
      "aria-describedby"
    );
  }

  activeInfoButton = null;
  infoTooltipPinned = false;
}

function setupInfoTooltips() {
  ensureInfoTooltip();

  document.addEventListener(
    "mouseover",
    event => {
      const button =
        event.target.closest(".info-dot");

      if (
        button
        && !infoTooltipPinned
      ) {
        showInfoTooltip(button);
      }
    }
  );

  document.addEventListener(
    "mouseout",
    event => {
      const button =
        event.target.closest(".info-dot");

      if (
        button
        && !infoTooltipPinned
        && !button.contains(event.relatedTarget)
      ) {
        hideInfoTooltip(true);
      }
    }
  );

  document.addEventListener(
    "focusin",
    event => {
      const button =
        event.target.closest(".info-dot");

      if (button) {
        showInfoTooltip(button);
      }
    }
  );

  document.addEventListener(
    "focusout",
    event => {
      const button =
        event.target.closest(".info-dot");

      if (
        button
        && !infoTooltipPinned
      ) {
        hideInfoTooltip(true);
      }
    }
  );

  document.addEventListener(
    "click",
    event => {
      const button =
        event.target.closest(".info-dot");

      if (button) {
        event.preventDefault();
        event.stopPropagation();

        const isSamePinnedButton =
          activeInfoButton === button
          && infoTooltipPinned;

        if (isSamePinnedButton) {
          hideInfoTooltip(true);
        } else {
          showInfoTooltip(
            button,
            { pinned: true }
          );
        }

        return;
      }

      if (
        !event.target.closest(
          ".info-tooltip"
        )
      ) {
        hideInfoTooltip(true);
      }
    }
  );

  document.addEventListener(
    "keydown",
    event => {
      if (event.key === "Escape") {
        hideInfoTooltip(true);

        if (activeInfoButton) {
          activeInfoButton.focus();
        }
      }
    }
  );

  window.addEventListener(
    "resize",
    () => hideInfoTooltip(true)
  );

  window.addEventListener(
    "scroll",
    () => hideInfoTooltip(true),
    true
  );
}


function profileRow(row, field) {
  const v = numericValue(row, field);

  const pct =
    v === null
      ? 0
      : clamp01(v) * 100;

  return `
    <div class="profile-row">
      <div class="profile-label">
        ${infoLabel(field)}
      </div>

      <div
        class="profile-track"
        aria-label="${escapeHTML(field)} ${
          v === null
            ? "not available"
            : v.toFixed(3)
        }"
      >
        <div
          class="profile-fill"
          style="width:${pct.toFixed(1)}%"
        ></div>
      </div>

      <div class="profile-value">
        ${
          v === null
            ? "NA"
            : v.toFixed(3)
        }
      </div>
    </div>
  `;
}

function actionContextHTML(row) {
  return `
    <div class="action-context">
      <h3>Action context</h3>

      <div class="context-grid">
        <div class="context-item">
          <span>Atlas assignment</span>

          <strong>
            ${escapeHTML(value(row, "Atlas state"))}
          </strong>
        </div>

        <div class="context-item">
          <span>Recommended next action</span>

          <strong>
            ${escapeHTML(value(row, "Recommended action"))}
          </strong>
        </div>

        <div class="context-item">
          <span>Primary limiting axis</span>

          <strong>
            ${escapeHTML(value(row, "Dominant limitation"))}
          </strong>
        </div>

        <div class="context-item">
          <span>Expert comparison</span>

          <strong>
            ${escapeHTML(value(row, "Atlas-expert match"))}
          </strong>
        </div>
      </div>

      <p class="context-note">
        This summary reports the finalized NeuroMisfoldome Atlas v1
        assignment and supporting evidence profile. It does not infer
        causality, pathogenicity, or clinical interpretation.
      </p>
    </div>
  `;
}

function externalResourceLinks(row) {
  const gene =
    encodeURIComponent(
      value(row, "Gene")
    );

  const rawGene =
    value(row, "Gene");

  return `
    <div class="external-resource-block">
      <p class="external-resource-heading">
        Search current external resources
      </p>

      <div
        class="resource-links"
        aria-label="Current external gene resources"
      >
        <a
          href="https://www.uniprot.org/uniprotkb?query=${gene}"
          target="_blank"
          rel="noopener noreferrer"
        >
          UniProt search
        </a>

        <a
          href="https://www.ncbi.nlm.nih.gov/clinvar/?term=${gene}%5Bgene%5D"
          target="_blank"
          rel="noopener noreferrer"
        >
          ClinVar search
        </a>

        <a
          href="https://alphafold.ebi.ac.uk/search/text/${gene}"
          target="_blank"
          rel="noopener noreferrer"
        >
          AlphaFold search
        </a>

        <a
          href="https://pubmed.ncbi.nlm.nih.gov/?term=${gene}%20neurodegeneration"
          target="_blank"
          rel="noopener noreferrer"
        >
          PubMed search
        </a>
      </div>

      <p class="external-resource-note">
        These links query current third-party resources and may display content updated after the frozen Atlas v1 release.
      </p>

      <div class="gene-record-actions">
        <button
          class="add-comparison-button"
          type="button"
          data-gene="${escapeHTML(rawGene)}"
        >
          Add to comparison
        </button>

        <button
          class="download-gene-record-button"
          type="button"
          data-gene="${escapeHTML(rawGene)}"
        >
          Download protein record
        </button>

        <button
          class="copy-link-button"
          type="button"
          data-gene="${escapeHTML(rawGene)}"
        >
          Copy protein link
        </button>
      </div>
    </div>
  `;
}

function annotationItem(row, field) {
  return `
    <li>
      <span>${infoLabel(field)}</span>

      <strong>
        ${escapeHTML(value(row, field))}
      </strong>
    </li>
  `;
}


function downloadSingleProteinRecord(gene) {
  const row =
    atlasByGene.get(
      String(gene).toUpperCase()
    );

  if (!row) {
    showToast(
      "Protein record could not be found"
    );

    return;
  }

  const csv =
    Papa.unparse(
      [row],
      {
        columns: allBrowserColumns
      }
    );

  const blob =
    new Blob(
      [csv],
      {
        type:
          "text/csv;charset=utf-8;"
      }
    );

  const objectURL =
    URL.createObjectURL(blob);

  const link =
    document.createElement("a");

  link.href = objectURL;

  link.download =
    `neuromisfoldome_atlas_`
    + `${value(row, "Gene")}_record_v1.csv`;

  document.body.appendChild(link);
  link.click();
  link.remove();

  URL.revokeObjectURL(objectURL);

  showToast(
    `Downloaded ${value(row, "Gene")} record`
  );
}

function addGeneToComparison(gene) {
  const normalizedGene =
    String(gene).toUpperCase();

  if (!atlasByGene.has(normalizedGene)) {
    showToast(
      "Protein is not present in Atlas v1"
    );

    return;
  }

  const selections =
    getComparisonSelections()
      .map(
        item =>
          item.toUpperCase()
      );

  if (
    selections.includes(
      normalizedGene
    )
  ) {
    showToast(
      `${normalizedGene} is already selected`
    );

    document
      .getElementById("compare")
      ?.scrollIntoView({
        behavior: "smooth",
        block: "start"
      });

    return;
  }

  const emptySelect =
    comparisonSelectIds
      .map(
        id =>
          document.getElementById(id)
      )
      .find(
        select =>
          select && !select.value
      );

  if (!emptySelect) {
    showToast(
      "The comparison already contains three proteins"
    );

    document
      .getElementById("compare")
      ?.scrollIntoView({
        behavior: "smooth",
        block: "start"
      });

    return;
  }

  emptySelect.value =
    normalizedGene;

  syncComparisonOptions();

  const selectedGenes =
    getUniqueComparisonGenes();

  if (selectedGenes.length >= 2) {
    runSelectedComparison({
      scroll: true
    });
  } else {
    setComparisonStatus(
      `${normalizedGene} added. Select at least one more protein.`
    );

    renderSelectedComparisonGenes(
      getComparisonRowsFromGenes(
        selectedGenes
      )
    );

    document
      .getElementById("compare")
      ?.scrollIntoView({
        behavior: "smooth",
        block: "start"
      });
  }
}


function updateGeneURL(gene) {
  const url = new URL(window.location.href);

  url.searchParams.set("gene", gene);
  url.searchParams.delete("compare");

  history.replaceState(
    {},
    "",
    url
  );
}

async function copyGeneLink(gene) {
  const url = new URL(window.location.href);

  url.searchParams.set("gene", gene);

  try {
    await navigator.clipboard.writeText(
      url.toString()
    );

    showToast(
      `Link copied for ${gene}`
    );
  } catch {
    window.prompt(
      "Copy this protein link:",
      url.toString()
    );
  }
}

/* Step 3H.4B expression UI functions START */
function expressionValue(row,key,fallback="Not available") {
  const raw=row?.[key];
  if(raw===undefined||raw===null||String(raw).trim()===""){return fallback;}
  return String(raw);
}
function expressionNumber(row,key,digits=3) {
  const raw=Number(row?.[key]);
  return Number.isFinite(raw)?raw.toFixed(digits):"Not available";
}
function signedExpressionNumber(row,key,digits=3) {
  const raw=Number(row?.[key]);
  if(!Number.isFinite(raw)){return "Not available";}
  return `${raw>=0?"+":""}${raw.toFixed(digits)}`;
}
function expressionCI(row) {
  const low=Number(row?.gene_ci_low);
  const high=Number(row?.gene_ci_high);
  if(!Number.isFinite(low)||!Number.isFinite(high)){return "Not available";}
  return `${low>=0?"+":""}${low.toFixed(3)} to ${high>=0?"+":""}${high.toFixed(3)}`;
}
function expressionProbability(row,key) {
  const raw=Number(row?.[key]);
  if(!Number.isFinite(raw)){return "Not available";}
  if(raw>0&&raw<0.001){return raw.toExponential(2);}
  return raw.toFixed(3);
}
function sentenceCase(text) {
  const cleaned=String(text??"").replaceAll("_"," ").trim();
  if(!cleaned){return "Not available";}
  return cleaned.charAt(0).toUpperCase()+cleaned.slice(1);
}
function prettyPopulationLabel(text) {
  const raw=String(text??"").trim();
  const labels={
    "SOX6_AGTR1":"SOX6/AGTR1",
    "SOX6_PART1":"SOX6/PART1",
    "SOX6_GFRA2":"SOX6/GFRA2",
    "CALB1_GEM_TRHR_pool":"CALB1/GEM + CALB1/TRHR pool",
    "Ex.L5_L6.THEMIS_TMEM233":"Ex.L5_L6.THEMIS/TMEM233",
    "Ex.L5.VAT1L":"Ex.L5.VAT1L",
    "L2/3 IT_10":"L2/3 IT_10",
    "L2/3 IT_2":"L2/3 IT_2"
  };
  return labels[raw]||raw.replaceAll("_"," ");
}
function expressionContextHTML(row) {
  const gene=value(row,"Gene").toUpperCase();
  const context=expressionByGene.get(gene);
  if(!context){return "";}
  const retention=Number(context.allen_dominant_class_retention_n_of_4);
  const retentionText=Number.isFinite(retention)?`${Math.round(retention)}/4 leave-one-donor-out analyses`:"Not available";
  return `
    <section class="neural-context-section" aria-label="Human neural expression context">
      <div class="neural-context-header">
        <div>
          <p class="neural-context-kicker">Biological overlay</p>
          <h3>Human neural expression context</h3>
        </div>
        <span class="neural-overlay-badge">Independent of Atlas routing</span>
      </div>
      <p class="neural-context-intro">Human transcriptomic measurements provide anatomical and cellular context and were not used to derive Atlas state, recommended action, readiness, opportunity, or priority.</p>
      <div class="neural-context-grid">
        <article class="neural-context-card">
          <span class="neural-context-source">GTEx v10</span>
          <h4>Regional context</h4>
          <div class="neural-context-metric">
            <span>Highest-expression neural region</span>
            <strong>${escapeHTML(expressionValue(context,"gtex_highest_neural_region"))}</strong>
          </div>
          <div class="neural-context-metric">
            <span>Regional specificity, τ</span>
            <strong>${expressionNumber(context,"gtex_regional_tau",3)}</strong>
          </div>
          <div class="neural-context-metric">
            <span>Effective breadth</span>
            <strong>${expressionNumber(context,"gtex_effective_breadth",2)} / 13</strong>
          </div>
        </article>
        <article class="neural-context-card">
          <span class="neural-context-source">Allen Human Whole-Brain</span>
          <h4>Cell-class context</h4>
          <div class="neural-context-metric">
            <span>Highest-expression cell class</span>
            <strong>${escapeHTML(expressionValue(context,"allen_highest_cell_class"))}</strong>
          </div>
          <div class="neural-context-metric">
            <span>Cell-class specificity, τ</span>
            <strong>${expressionNumber(context,"allen_cell_class_tau",3)}</strong>
          </div>
          <div class="neural-context-metric">
            <span>Effective breadth</span>
            <strong>${expressionNumber(context,"allen_effective_breadth",2)} / 11</strong>
          </div>
          <div class="neural-context-metric">
            <span>Dominant-class donor stability</span>
            <strong>${escapeHTML(retentionText)}</strong>
          </div>
        </article>
        <article class="neural-context-card neural-context-integrated">
          <span class="neural-context-source">Integrated context</span>
          <h4>Integrated neural-context specificity</h4>
          <div class="neural-context-score">${expressionNumber(context,"integrated_neural_context_specificity",3)}</div>
          <span class="neural-context-scale">0–1 percentile-rank score</span>
          <div class="neural-context-metric neural-context-profile">
            <span>Neural-context and opportunity profile</span>
            <strong>${escapeHTML(sentenceCase(expressionValue(context,"context_opportunity_profile")))}</strong>
          </div>
          <p>Equal-weighted mean of within-cohort percentile ranks derived from regional and cell-class τ specificity.</p>
        </article>
      </div>
      <p class="neural-context-footnote">GTEx values summarize 13 neural regions, whereas Allen values summarize 11 donor-balanced major cell classes across four donors. These baseline transcriptomic measurements provide biological context and do not establish pathogenicity, causality, or selective vulnerability.</p>
    </section>
  `;
}
function singleDiseaseContrastHTML(rows) {
  const r=rows[0];
  const facet=expressionValue(r,"disease_facet");
  const q=expressionProbability(r,"gene_q_global_family");
  const qLabel=facet.startsWith("ALS")
    ?"FDR q, 17-gene family"
    :facet.startsWith("Alzheimer")
      ?"FDR q, 5-gene family"
      :"FDR q";
  const detection=expressionValue(r,"detection_status","");
  const detectionHTML=detection&&detection!=="well detected"&&detection!=="included in well-detected sensitivity"&&detection!=="not flagged"?`<span class="disease-detection-badge">${escapeHTML(sentenceCase(detection))}</span>`:"";
  const aggregateSupported=String(r.aggregate_shift_supported).toLowerCase()==="true";
  const aggregateNote=`${Number(r.n_genes_in_aggregate)}-gene aggregate: Δ ${signedExpressionNumber(r,"aggregate_mean_delta_log2_cpm",3)}, exact P = ${expressionProbability(r,"aggregate_exact_p")}${aggregateSupported?".":"; aggregate shift not statistically supported."}`;
  return `
    <div class="disease-context-body">
      <div class="disease-context-heading">
        <div>
          <span class="disease-context-facet">${escapeHTML(facet)}</span>
          <strong>${escapeHTML(prettyPopulationLabel(expressionValue(r,"vulnerable_population")))} versus ${escapeHTML(prettyPopulationLabel(expressionValue(r,"comparator_population")))}</strong>
        </div>
        ${detectionHTML}
      </div>
      <p class="disease-reference">${escapeHTML(expressionValue(r,"reference_context"))}</p>
      <p class="disease-sign-convention">Δ = vulnerable population − comparator population; positive values indicate higher expression in the vulnerable population.</p>
      <div class="disease-metric-grid">
        <div><span>Mean paired Δ</span><strong>${signedExpressionNumber(r,"gene_mean_delta_log2_cpm",3)}</strong></div>
        <div><span>95% CI</span><strong>${escapeHTML(expressionCI(r))}</strong></div>
        <div><span>${escapeHTML(qLabel)}</span><strong>${escapeHTML(q)}</strong></div>
        <div><span>Direction</span><strong>${escapeHTML(sentenceCase(expressionValue(r,"gene_direction")))}</strong></div>
      </div>
      <p class="disease-aggregate-note">${escapeHTML(aggregateNote)}</p>
    </div>
  `;
}
function parkinsonianDiseaseHTML(rows) {
  const order={PRIMARY:0,LINEAGE_SENSITIVITY:1,RESISTANT_SENSITIVITY:2};
  const sorted=[...rows].sort((a,b)=>(order[a.contrast_role]??9)-(order[b.contrast_role]??9));
  const primary=sorted.find(r=>r.contrast_role==="PRIMARY")||sorted[0];
  const changes=String(primary.direction_changes_across_comparators).toLowerCase()==="true";
  const tableRows=sorted.map(r=>`
    <tr>
      <td>${escapeHTML(prettyPopulationLabel(expressionValue(r,"comparator_population")))}</td>
      <td>${signedExpressionNumber(r,"gene_mean_delta_log2_cpm",2)}</td>
      <td>${escapeHTML(expressionCI(r))}</td>
      <td>${expressionProbability(r,"gene_q_global_family")}</td>
    </tr>
  `).join("");
  return `
    <div class="disease-context-body">
      <div class="disease-context-heading">
        <div>
          <span class="disease-context-facet">Parkinsonian / synucleinopathy</span>
          <strong>${escapeHTML(prettyPopulationLabel(expressionValue(primary,"vulnerable_population")))} across three prespecified comparators</strong>
        </div>
        ${changes?'<span class="disease-direction-badge">Direction changes across comparators</span>':""}
      </div>
      <p class="disease-reference">${escapeHTML(expressionValue(primary,"reference_context"))}</p>
      <p class="disease-sign-convention">Δ = vulnerable population − comparator population; positive values indicate higher expression in the vulnerable population.</p>
      <div class="disease-table-wrap">
        <table class="disease-context-table">
          <thead><tr><th>Comparator</th><th>Mean paired Δ</th><th>95% CI</th><th>Global FDR q (21 tests)</th></tr></thead>
          <tbody>${tableRows}</tbody>
        </table>
      </div>
      <p class="disease-aggregate-note">Primary 7-gene aggregate versus ${escapeHTML(prettyPopulationLabel(expressionValue(primary,"comparator_population")))}: Δ ${signedExpressionNumber(primary,"aggregate_mean_delta_log2_cpm",3)}, exact P = ${expressionProbability(primary,"aggregate_exact_p")}. Direction and magnitude depend on comparator population.</p>
    </div>
  `;
}
function diseaseContextHTML(row) {
  const gene=value(row,"Gene").toUpperCase();
  const rows=diseaseContextByGene.get(gene)||[];
  if(!rows.length){return "";}
  const facet=expressionValue(rows[0],"disease_facet");
  const content=facet.startsWith("Parkinsonian")?parkinsonianDiseaseHTML(rows):singleDiseaseContrastHTML(rows);
  const contextLabel=facet.startsWith("Parkinsonian")?"3 prespecified comparators":`${expressionValue(rows[0],"n_paired_donors")} paired donors`;
  return `
    <details class="disease-context-details">
      <summary>
        <span>
          <span class="disease-summary-kicker">Reference-donor expression overlay</span>
          <strong>Disease-relevant neuronal context</strong>
        </span>
        <span class="disease-summary-meta">${escapeHTML(contextLabel)}</span>
      </summary>
      ${content}
      <p class="disease-context-caution">These baseline transcriptomic contrasts are comparator-dependent contextual measurements and do not establish pathogenicity, causality, or selective vulnerability.</p>
    </details>
  `;
}
/* Step 3H.4B expression UI functions END */

function renderGeneCard(
  row,
  options = {}
) {
  const card =
    document.getElementById("geneCard");

  const stability =
    stabilityCategory(row);

  card.classList.remove("empty-card");

  card.innerHTML = `
    <div class="gene-card-header">
      <div>
        <h3 class="gene-title">
          ${escapeHTML(value(row, "Gene"))}
        </h3>

        <p class="protein-name">
          ${escapeHTML(value(row, "Full protein name"))}
        </p>

        ${externalResourceLinks(row)}
      </div>

      <div class="badge-row">
        <span
          class="badge ${atlasStateClass(value(row, "Atlas state"))}"
        >
          ${escapeHTML(value(row, "Atlas state"))}
        </span>

        <span
          class="badge ${atlasActionClass(value(row, "Recommended action"))}"
        >
          ${escapeHTML(value(row, "Recommended action"))}
        </span>

        <span class="badge ${stability.css}">
          ${escapeHTML(stability.label)}
        </span>

      </div>
    </div>

    ${actionContextHTML(row)}

    <div class="card-grid">
      <div class="metric-card">
        <span>Disease class</span>

        <strong>
          ${escapeHTML(value(row, "Disease class"))}
        </strong>
      </div>

      <div class="metric-card">
        <span>Cohort status</span>

        <strong>
          ${escapeHTML(value(row, "Cohort status"))}
        </strong>
      </div>

      <div class="metric-card">
        <span>Priority rank</span>

        <strong>
          ${formatRank(row)}
        </strong>
      </div>

      <div class="metric-card">
        <span>Misfolding-feature burden</span>

        <strong>
          ${escapeHTML(value(row, "Misfolding-feature burden"))}
        </strong>
      </div>
    </div>

    <div class="evidence-layout">
      <div class="evidence-panel">
        <h3>Evidence profile</h3>

        <p class="profile-note">
          Bar length reports the magnitude of each normalized Atlas
          axis. Higher values are not uniformly favorable across all
          axes and should be interpreted with the field definitions.
        </p>

        ${profileRow(row, "Evidence completeness")}
        ${profileRow(row, "Clinical anchoring")}
        ${profileRow(row, "Population representation")}
        ${profileRow(row, "Assay support")}
        ${profileRow(row, "Assay gap")}
        ${profileRow(row, "Readiness")}
        ${profileRow(row, "Opportunity")}
        ${profileRow(row, "Bootstrap stability")}
      </div>

      <div class="evidence-panel">
        <h3>Misfolding and expert annotations</h3>

        <ul class="annotation-list">
          ${annotationItem(row, "Misfolding-feature burden")}
          ${annotationItem(row, "Misfolding-feature burden label")}
          ${annotationItem(row, "Disorder")}
          ${annotationItem(row, "Low-complexity/bias")}
          ${annotationItem(row, "Composition proxy")}
          ${annotationItem(row, "Specific keyword")}
          ${annotationItem(row, "Aggregation/inclusion descriptive")}
          ${annotationItem(row, "Expert consensus action")}
          ${annotationItem(row, "Atlas-expert match")}
        </ul>
      </div>
    </div>
    ${expressionContextHTML(row)}
    ${diseaseContextHTML(row)}
  `;

  const copyButton =
    card.querySelector(
      ".copy-link-button"
    );

  copyButton?.addEventListener(
    "click",
    () => copyGeneLink(
      value(row, "Gene")
    )
  );

  const comparisonButton =
    card.querySelector(
      ".add-comparison-button"
    );

  comparisonButton?.addEventListener(
    "click",
    () => addGeneToComparison(
      value(row, "Gene")
    )
  );

  const downloadButton =
    card.querySelector(
      ".download-gene-record-button"
    );

  downloadButton?.addEventListener(
    "click",
    () => downloadSingleProteinRecord(
      value(row, "Gene")
    )
  );

  updateGeneURL(
    value(row, "Gene")
  );

  if (options.scroll !== false) {
    document
      .getElementById("gene-card-section")
      .scrollIntoView({
        behavior: "smooth",
        block: "start"
      });
  }
}

function clearLegacyAtlasTableState() {
  const migrationKey =
    "neuromisfoldomeAtlasTableOrthogonalSearchV3";

  try {
    if (
      sessionStorage.getItem(migrationKey)
      === "complete"
    ) {
      return;
    }

    [
      sessionStorage,
      localStorage
    ].forEach(storage => {
      Object.keys(storage)
        .filter(
          key =>
            key.startsWith(
              "DataTables_atlasTable"
            )
        )
        .forEach(
          key =>
            storage.removeItem(key)
        );
    });

    sessionStorage.setItem(
      migrationKey,
      "complete"
    );

  } catch (error) {
    console.warn(
      "Could not clear legacy DataTables state:",
      error
    );
  }
}

function buildTable(rows) {
  const tbody =
    document.querySelector(
      "#atlasTable tbody"
    );

  tbody.innerHTML = rows
    .map(row => `
      <tr
        data-gene="${escapeHTML(value(row, "Gene"))}"
      >
        ${
          visibleColumns
            .map((column, index) => {
              const rawColumnValue =
                value(row, column, "").trim();

              const filterText =
                index === 0
                  ? searchIndexForRow(row)
                  : rawColumnValue;

              return (
                `<td data-search="${escapeHTML(filterText)}">`
                + `${tableCellHTML(row, column)}`
                + `</td>`
              );
            })
            .join("")
        }
      </tr>
    `)
    .join("");

  clearLegacyAtlasTableState();

  atlasTable =
    $("#atlasTable").DataTable({
      pageLength: 10,
      lengthMenu: [10, 25, 34],
      order: [[6, "asc"]],
      autoWidth: false,

      language: {
        emptyTable:
          "No Atlas proteins are available.",

        zeroRecords:
          "No proteins match the current search and filters."
      },

      stateSave: true,
      stateDuration: -1,

      createdRow: function(row) {
        const gene =
          String(
            row.dataset.gene || ""
          ).trim();

        row.dataset.gene = gene;

        row.tabIndex = 0;

        row.setAttribute(
          "role",
          "button"
        );

        row.setAttribute(
          "aria-label",
          `Open ${gene} protein summary`
        );
      }
    });

  atlasTable.on(
    "draw",
    updateFilterSummary
  );

  $("#atlasTable tbody").on(
    "click",
    "tr",
    function() {
      const gene =
        String(
          this.dataset.gene || ""
        ).toUpperCase();

      const atlasRow =
        atlasByGene.get(gene);

      if (atlasRow) {
        renderGeneCard(atlasRow);
      }
    }
  );

  $("#atlasTable tbody").on(
    "keydown",
    "tr",
    function(event) {
      if (
        event.key !== "Enter"
        && event.key !== " "
      ) {
        return;
      }

      event.preventDefault();

      const gene =
        String(
          this.dataset.gene || ""
        ).toUpperCase();

      const atlasRow =
        atlasByGene.get(gene);

      if (atlasRow) {
        renderGeneCard(atlasRow);
      }
    }
  );
}

function escapeRegex(text) {
  return String(text).replace(
    /[.*+?^${}()|[\]\\]/g,
    "\\$&"
  );
}

function applyDropdownFilters() {
  if (!atlasTable) {
    return;
  }

  const disease =
    document.getElementById(
      "filterDisease"
    ).value;

  const state =
    document.getElementById(
      "filterState"
    ).value;

  const action =
    document.getElementById(
      "filterAction"
    ).value;

  const cohort =
    document.getElementById(
      "filterCohort"
    ).value;

  atlasTable
    .column(2)
    .search(
      disease
        ? `^${escapeRegex(disease)}$`
        : "",
      true,
      false
    );

  atlasTable
    .column(3)
    .search(
      cohort
        ? `^${escapeRegex(cohort)}$`
        : "",
      true,
      false
    );

  atlasTable
    .column(4)
    .search(
      state
        ? `^${escapeRegex(state)}$`
        : "",
      true,
      false
    );

  atlasTable
    .column(5)
    .search(
      action
        ? `^${escapeRegex(action)}$`
        : "",
      true,
      false
    );

  atlasTable.draw();
}

function getFilteredFullRows() {
  const displayedNodes =
    atlasTable
      .rows({
        search: "applied"
      })
      .nodes()
      .toArray();

  const genes =
    new Set(
      displayedNodes
        .map(
          node =>
            String(
              node.dataset.gene || ""
            ).toUpperCase()
        )
        .filter(Boolean)
    );

  return atlasRows.filter(
    row =>
      genes.has(
        value(
          row,
          "Gene"
        ).toUpperCase()
      )
  );
}

function downloadFilteredRows() {
  const rows =
    getFilteredFullRows();

  if (!rows.length) {
    alert(
      "No rows are available to download."
    );

    return;
  }

  const csv =
    Papa.unparse(
      rows,
      { columns: allBrowserColumns }
    );

  const blob =
    new Blob(
      [csv],
      { type: "text/csv;charset=utf-8;" }
    );

  const url =
    URL.createObjectURL(blob);

  const link =
    document.createElement("a");

  link.href = url;

  link.download =
    "neuromisfoldome_atlas_filtered_full_table_v1.csv";

  document.body.appendChild(link);
  link.click();
  link.remove();

  URL.revokeObjectURL(url);

  showToast(
    `Downloaded ${rows.length} filtered proteins with all ${allBrowserColumns.length} fields`
  );
}


function currentFilterState() {
  return {
    search:
      document.getElementById(
        "globalSearch"
      )?.value.trim() || "",

    disease:
      document.getElementById(
        "filterDisease"
      )?.value || "",

    state:
      document.getElementById(
        "filterState"
      )?.value || "",

    action:
      document.getElementById(
        "filterAction"
      )?.value || "",

    cohort:
      document.getElementById(
        "filterCohort"
      )?.value || ""
  };
}

function updateFilterURL() {
  if (suppressFilterURLUpdate) {
    return;
  }

  const filters =
    currentFilterState();

  const url =
    new URL(window.location.href);

  Object.entries(
    filterURLParameters
  ).forEach(([key, parameter]) => {
    const filterValue =
      filters[key];

    if (filterValue) {
      url.searchParams.set(
        parameter,
        filterValue
      );
    } else {
      url.searchParams.delete(
        parameter
      );
    }
  });

  history.replaceState(
    {},
    "",
    url
  );
}

function filteredViewURL() {
  const filters =
    currentFilterState();

  const url =
    new URL(window.location.href);

  url.search = "";

  Object.entries(
    filterURLParameters
  ).forEach(([key, parameter]) => {
    const filterValue =
      filters[key];

    if (filterValue) {
      url.searchParams.set(
        parameter,
        filterValue
      );
    }
  });

  return url;
}

async function copyFilteredViewLink() {
  const url =
    filteredViewURL();

  try {
    await navigator.clipboard.writeText(
      url.toString()
    );

    showToast(
      "Filtered-view link copied"
    );
  } catch {
    window.prompt(
      "Copy this filtered-view link:",
      url.toString()
    );
  }
}

function filterChipHTML(
  key,
  label,
  filterValue
) {
  return `
    <span class="filter-chip">
      ${escapeHTML(label)}:
      ${escapeHTML(filterValue)}

      <button
        type="button"
        data-clear-filter="${escapeHTML(key)}"
        aria-label="Remove ${escapeHTML(label)} filter"
      >
        ×
      </button>
    </span>
  `;
}

function updateFilterSummary() {
  if (!atlasTable) {
    return;
  }

  const filteredCount =
    atlasTable
      .rows({ search: "applied" })
      .count();

  const totalCount =
    atlasTable
      .rows()
      .count();

  const resultCount =
    document.getElementById(
      "resultCount"
    );

  if (resultCount) {
    resultCount.textContent =
      `Showing ${filteredCount} of `
      + `${totalCount} proteins`;
  }

  const filters =
    currentFilterState();

  const chipDefinitions = [
    ["search", "Search", filters.search],
    ["disease", "Disease", filters.disease],
    ["state", "State", filters.state],
    ["action", "Action", filters.action],
    ["cohort", "Cohort", filters.cohort]
  ];

  const chipContainer =
    document.getElementById(
      "activeFilterChips"
    );

  if (chipContainer) {
    chipContainer.innerHTML =
      chipDefinitions
        .filter(
          item => Boolean(item[2])
        )
        .map(
          item =>
            filterChipHTML(
              item[0],
              item[1],
              item[2]
            )
        )
        .join("");
  }
}

function clearIndividualFilter(key) {
  const elementMap = {
    search: "globalSearch",
    disease: "filterDisease",
    state: "filterState",
    action: "filterAction",
    cohort: "filterCohort"
  };

  const element =
    document.getElementById(
      elementMap[key]
    );

  if (!element) {
    return;
  }

  element.value = "";

  if (key === "search") {
    atlasTable
      .search("")
      .draw();
  } else {
    applyDropdownFilters();
  }

  updateFilterURL();
  updateFilterSummary();
}

function applyFiltersFromURL() {
  const parameters =
    new URLSearchParams(
      window.location.search
    );

  const hasURLFilters =
    Object.values(
      filterURLParameters
    ).some(
      parameter =>
        parameters.has(parameter)
    );

  if (!hasURLFilters) {
    updateFilterSummary();
    return;
  }

  suppressFilterURLUpdate = true;

  const searchValue =
    parameters.get(
      filterURLParameters.search
    ) || "";

  const diseaseValue =
    parameters.get(
      filterURLParameters.disease
    ) || "";

  const stateValue =
    parameters.get(
      filterURLParameters.state
    ) || "";

  const actionValue =
    parameters.get(
      filterURLParameters.action
    ) || "";

  const cohortValue =
    parameters.get(
      filterURLParameters.cohort
    ) || "";

  document.getElementById(
    "globalSearch"
  ).value = searchValue;

  document.getElementById(
    "filterDisease"
  ).value = diseaseValue;

  document.getElementById(
    "filterState"
  ).value = stateValue;

  document.getElementById(
    "filterAction"
  ).value = actionValue;

  document.getElementById(
    "filterCohort"
  ).value = cohortValue;

  atlasTable
    .search(searchValue);

  applyDropdownFilters({
    updateURL: false
  });

  suppressFilterURLUpdate = false;

  updateFilterSummary();
}


function setupControls() {
  document
    .getElementById("globalSearch")
    .addEventListener(
      "input",
      event => {
        atlasTable
          .search(event.target.value)
          .draw();

        updateFilterURL();
      }
    );

  [
    "filterDisease",
    "filterState",
    "filterAction",
    "filterCohort"
  ].forEach(id => {
    document
      .getElementById(id)
      .addEventListener(
        "change",
        () => applyDropdownFilters()
      );
  });

  document
    .getElementById("resetFiltersBtn")
    .addEventListener(
      "click",
      () => {
        document.getElementById(
          "globalSearch"
        ).value = "";

        [
          "filterDisease",
          "filterState",
          "filterAction",
          "filterCohort"
        ].forEach(id => {
          document.getElementById(id).value = "";
        });

        atlasTable.search("");
        atlasTable.columns().search("");
        atlasTable.state.clear();

        atlasTable
          .order([[6, "asc"]])
          .page.len(10)
          .draw();

        const url =
          new URL(window.location.href);

        Object.values(
          filterURLParameters
        ).forEach(parameter => {
          url.searchParams.delete(
            parameter
          );
        });

        history.replaceState(
          {},
          "",
          url
        );

        updateFilterSummary();
      }
    );

  document
    .getElementById("downloadFilteredBtn")
    .addEventListener(
      "click",
      downloadFilteredRows
    );

  document
    .getElementById("copyFilteredLinkBtn")
    ?.addEventListener(
      "click",
      copyFilteredViewLink
    );

  document
    .getElementById("activeFilterChips")
    ?.addEventListener(
      "click",
      event => {
        const button =
          event.target.closest(
            "[data-clear-filter]"
          );

        if (!button) {
          return;
        }

        clearIndividualFilter(
          button.dataset.clearFilter
        );
      }
    );

  document
    .getElementById("copyCitationBtn")
    .addEventListener(
      "click",
      async () => {
        const text =
          document
            .getElementById("citationText")
            .textContent;

        try {
          await navigator.clipboard.writeText(
            text
          );

          showToast("Citation copied");
        } catch {
          window.prompt(
            "Copy citation:",
            text
          );
        }
      }
    );
}

function applyDictionaryTooltips() {
  document
    .querySelectorAll(
      "#atlasTable th[data-field]"
    )
    .forEach(th => {
      const info =
        dictionaryMap.get(
          th.dataset.field
        );

      if (info?.description) {
        th.title =
          info.description;
      }
    });
}

function metadataValueHTML(label, val) {
  const text =
    String(
      val || "Not available"
    );

  if (
    /^https?:\/\//i.test(text)
  ) {
    return `
      <a
        href="${escapeHTML(text)}"
        target="_blank"
        rel="noopener noreferrer"
      >
        ${escapeHTML(text)}
      </a>
    `;
  }

  return `
    <strong>
      ${escapeHTML(text)}
    </strong>
  `;
}

function renderReleaseMetadata(meta) {
  const fields = [
    [
      "Resource",
      meta.resource_name
    ],
    [
      "Atlas release",
      meta.atlas_release
    ],
    [
      "Browser version",
      meta.browser_version
    ],
    [
      "Release status",
      meta.release_status
    ],
    [
      "Release date",
      meta.release_date
        || "Not available"
    ],
    [
      "Public browser",
      meta.browser_url
        || "Not available"
    ],
    [
      "Source repository",
      meta.repository_url
        || "Not available"
    ],
    [
      "Archive DOI or accession",
      meta.archive_doi
        || "Pending archival deposition"
    ],
    [
      "License",
      meta.license
        || "To be confirmed"
    ],
    [
      "Last updated",
      meta.last_updated
    ]
  ];

  document
    .getElementById("releaseMetadata")
    .innerHTML = fields
      .map(([label, val]) => `
        <div class="metadata-item">
          <span>
            ${escapeHTML(label)}
          </span>

          ${metadataValueHTML(label, val)}
        </div>
      `)
      .join("");

  document
    .getElementById("citationText")
    .textContent =
      meta.suggested_citation
      || (
        "NeuroMisfoldome Atlas Browser v1.0.0. "
        + "Formal archived dataset DOI and manuscript "
        + "citation pending."
      );
}


function comparisonGeneLabel(row) {
  const rank = numericValue(
    row,
    "Priority rank"
  );

  const rankText =
    rank === null
      ? ""
      : ` | rank ${Math.trunc(rank)}`;

  return (
    `${value(row, "Gene")} | `
    + `${value(row, "Full protein name")}`
    + rankText
  );
}

function populateComparisonSelectors(rows) {
  const orderedRows = [...rows].sort(
    (a, b) => {
      const rankA =
        numericValue(a, "Priority rank");

      const rankB =
        numericValue(b, "Priority rank");

      const safeA =
        rankA === null
          ? Number.POSITIVE_INFINITY
          : rankA;

      const safeB =
        rankB === null
          ? Number.POSITIVE_INFINITY
          : rankB;

      if (safeA !== safeB) {
        return safeA - safeB;
      }

      return value(a, "Gene").localeCompare(
        value(b, "Gene")
      );
    }
  );

  comparisonSelectIds.forEach(
    (selectId, index) => {
      const select =
        document.getElementById(selectId);

      if (!select) {
        return;
      }

      const placeholder =
        index === 0
          ? "Select first protein"
          : index === 1
            ? "Select second protein"
            : "Select optional third protein";

      select.innerHTML =
        `<option value="">${placeholder}</option>`;

      orderedRows.forEach(row => {
        const option =
          document.createElement("option");

        option.value =
          value(row, "Gene");

        option.textContent =
          comparisonGeneLabel(row);

        select.appendChild(option);
      });
    }
  );

  syncComparisonOptions();
}

function getComparisonSelections() {
  return comparisonSelectIds
    .map(
      selectId =>
        document.getElementById(selectId)?.value || ""
    )
    .filter(Boolean);
}

function getUniqueComparisonGenes() {
  return [
    ...new Set(
      getComparisonSelections().map(
        gene => gene.toUpperCase()
      )
    )
  ];
}

function syncComparisonOptions() {
  const selected =
    getComparisonSelections();

  comparisonSelectIds.forEach(
    selectId => {
      const select =
        document.getElementById(selectId);

      if (!select) {
        return;
      }

      [...select.options].forEach(
        option => {
          if (!option.value) {
            option.disabled = false;
            return;
          }

          option.disabled =
            selected.includes(option.value)
            && option.value !== select.value;
        }
      );
    }
  );
}

function setComparisonStatus(
  message,
  statusClass = ""
) {
  const status =
    document.getElementById(
      "comparisonStatus"
    );

  status.textContent = message;

  status.classList.remove(
    "error",
    "success"
  );

  if (statusClass) {
    status.classList.add(statusClass);
  }
}

function comparisonValuesAreSame(
  rows,
  field
) {
  const values =
    rows.map(
      row =>
        value(row, field)
          .trim()
          .toLowerCase()
    );

  return (
    new Set(values).size === 1
  );
}

function comparisonSummaryChip(
  same,
  sameText,
  differentText
) {
  const css =
    same
      ? "same"
      : "different";

  const text =
    same
      ? sameText
      : differentText;

  return `
    <span class="comparison-chip ${css}">
      ${escapeHTML(text)}
    </span>
  `;
}


function renderSelectedComparisonGenes(rows) {
  const container =
    document.getElementById(
      "comparisonSelectedProteins"
    );

  if (!container) {
    return;
  }

  container.innerHTML =
    rows
      .map(
        row => `
          <span class="selected-protein-chip">
            ${escapeHTML(value(row, "Gene"))}

            <button
              type="button"
              data-remove-comparison-gene="${escapeHTML(value(row, "Gene"))}"
              aria-label="Remove ${escapeHTML(value(row, "Gene"))} from comparison"
            >
              ×
            </button>
          </span>
        `
      )
      .join("");
}

function removeGeneFromComparison(gene) {
  const normalizedGene =
    String(gene).toUpperCase();

  comparisonSelectIds.forEach(
    selectId => {
      const select =
        document.getElementById(selectId);

      if (
        select
        && select.value.toUpperCase()
          === normalizedGene
      ) {
        select.value = "";
      }
    }
  );

  syncComparisonOptions();

  const remainingGenes =
    getUniqueComparisonGenes();

  const remainingRows =
    getComparisonRowsFromGenes(
      remainingGenes
    );

  renderSelectedComparisonGenes(
    remainingRows
  );

  if (remainingRows.length >= 2) {
    renderProteinComparison(
      remainingRows,
      {
        updateURL: true,
        scroll: false
      }
    );

    return;
  }

  activeComparisonGenes = [];

  enableComparisonActions(false);

  document
    .getElementById(
      "comparisonSummary"
    )
    .innerHTML = "";

  const results =
    document.getElementById(
      "comparisonResults"
    );

  results.classList.add(
    "empty-comparison"
  );

  results.innerHTML = `
    <p>
      Select at least two proteins to display
      the comparison matrix.
    </p>
  `;

  setComparisonStatus(
    remainingRows.length === 1
      ? `${value(remainingRows[0], "Gene")} remains selected. Select one more protein.`
      : "Select at least two different proteins."
  );

  const url =
    new URL(window.location.href);

  url.searchParams.delete("compare");

  history.replaceState(
    {},
    "",
    url
  );
}


function comparisonSummaryHTML(rows) {
  const sameState =
    comparisonValuesAreSame(
      rows,
      "Atlas state"
    );

  const sameAction =
    comparisonValuesAreSame(
      rows,
      "Recommended action"
    );

  const sameDisease =
    comparisonValuesAreSame(
      rows,
      "Disease class"
    );

  const sameCohort =
    comparisonValuesAreSame(
      rows,
      "Cohort status"
    );

  const sameExpert =
    comparisonValuesAreSame(
      rows,
      "Expert consensus action"
    );

  return `
    ${comparisonSummaryChip(
      sameState,
      "Same Atlas state",
      "Different Atlas states"
    )}

    ${comparisonSummaryChip(
      sameAction,
      "Same recommended action",
      "Different recommended actions"
    )}

    ${comparisonSummaryChip(
      sameDisease,
      "Same disease class",
      "Different disease classes"
    )}

    ${comparisonSummaryChip(
      sameCohort,
      "Same cohort status",
      "Different cohort status"
    )}

    ${comparisonSummaryChip(
      sameExpert,
      "Same expert consensus",
      "Different expert consensus"
    )}
  `;
}

function comparisonFieldValue(
  row,
  field
) {
  if (field === "Priority rank") {
    return formatRank(row);
  }

  const numericFields = new Set([
    "Readiness",
    "Opportunity",
    "Evidence completeness",
    "Clinical anchoring",
    "Population representation",
    "Assay support",
    "Assay gap",
    "Bootstrap stability"
  ]);

  if (numericFields.has(field)) {
    return formatNumber(
      row,
      field,
      3
    );
  }

  return value(row, field);
}

function comparisonMatrixRow(
  rows,
  field
) {
  const same =
    comparisonValuesAreSame(
      rows,
      field
    );

  const rowClass =
    same
      ? "comparison-same"
      : "comparison-different";

  return `
    <tr class="${rowClass}">
      <th scope="row">
        ${infoLabel(field)}
      </th>

      ${rows
        .map(
          row => `
            <td>
              ${escapeHTML(
                comparisonFieldValue(
                  row,
                  field
                )
              )}
            </td>
          `
        )
        .join("")}
    </tr>
  `;
}

function comparisonMatrixHTML(rows) {
  const differencesOnly =
    document.getElementById(
      "showOnlyDifferences"
    )?.checked === true;

  const fieldsToRender =
    differencesOnly
      ? comparisonMatrixFields.filter(
          field =>
            !comparisonValuesAreSame(
              rows,
              field
            )
        )
      : comparisonMatrixFields;

  const bodyHTML =
    fieldsToRender.length
      ? fieldsToRender
          .map(
            field =>
              comparisonMatrixRow(
                rows,
                field
              )
          )
          .join("")
      : `
          <tr>
            <td
              class="comparison-no-differences"
              colspan="${rows.length + 1}"
            >
              No differing fields remain under the
              current comparison setting.
            </td>
          </tr>
        `;

  return `
    <div class="comparison-matrix-wrapper">
      <table class="comparison-matrix">
        <caption>
          Side-by-side NeuroMisfoldome Atlas comparison
        </caption>

        <thead>
          <tr>
            <th scope="col">Atlas field</th>

            ${rows
              .map(
                row => `
                  <th scope="col">
                    <span class="comparison-gene-heading">
                      ${escapeHTML(value(row, "Gene"))}
                    </span>

                    <span class="comparison-protein-name">
                      ${escapeHTML(
                        value(
                          row,
                          "Full protein name"
                        )
                      )}
                    </span>
                  </th>
                `
              )
              .join("")}
          </tr>
        </thead>

        <tbody>
          ${bodyHTML}
        </tbody>
      </table>
    </div>
  `;
}

function comparisonProfileCard(row) {
  const stability =
    stabilityCategory(row);

  return `
    <article class="comparison-profile-card">
      <h4>
        ${escapeHTML(value(row, "Gene"))}
      </h4>

      <p class="comparison-card-protein">
        ${escapeHTML(
          value(
            row,
            "Full protein name"
          )
        )}
      </p>

      <div class="badge-row">
        <span
          class="badge ${atlasStateClass(value(row, "Atlas state"))}"
        >
          ${escapeHTML(
            value(row, "Atlas state")
          )}
        </span>

        <span
          class="badge ${atlasActionClass(value(row, "Recommended action"))}"
        >
          ${escapeHTML(
            value(
              row,
              "Recommended action"
            )
          )}
        </span>

        <span class="badge ${stability.css}">
          ${escapeHTML(stability.label)}
        </span>
      </div>

      ${comparisonProfileFields
        .map(
          field =>
            profileRow(row, field)
        )
        .join("")}
    </article>
  `;
}

function comparisonProfilesHTML(rows) {
  return `
    <h3 class="comparison-profile-heading">
      Comparative evidence profiles
    </h3>

    <p class="comparison-profile-note">
      Bar length reports the magnitude of each normalized
      Atlas axis. Higher values are not uniformly favorable
      across all axes.
    </p>

    <div class="comparison-profile-grid">
      ${rows
        .map(
          row =>
            comparisonProfileCard(row)
        )
        .join("")}
    </div>

    <p class="comparison-footer-note">
      The comparison reports values from the frozen
      NeuroMisfoldome Atlas v1 browser table. Differences
      describe evidence architecture and experimental
      prioritization, not pathogenicity or clinical status.
    </p>
  `;
}

function updateComparisonURL(genes) {
  const url =
    new URL(window.location.href);

  url.searchParams.set(
    "compare",
    genes.join(",")
  );

  url.searchParams.delete("gene");

  history.replaceState(
    {},
    "",
    url
  );
}

function getComparisonRowsFromGenes(
  genes
) {
  return genes
    .map(
      gene =>
        atlasByGene.get(
          gene.toUpperCase()
        )
    )
    .filter(Boolean);
}

function enableComparisonActions(enabled) {
  const downloadButton =
    document.getElementById(
      "downloadComparisonBtn"
    );

  const copyButton =
    document.getElementById(
      "copyComparisonLinkBtn"
    );

  if (downloadButton) {
    downloadButton.disabled =
      !enabled;
  }

  if (copyButton) {
    copyButton.disabled =
      !enabled;
  }
}

function renderProteinComparison(
  rows,
  options = {}
) {
  const results =
    document.getElementById(
      "comparisonResults"
    );

  const summary =
    document.getElementById(
      "comparisonSummary"
    );

  if (
    rows.length < 2
    || rows.length > 3
  ) {
    setComparisonStatus(
      "Select two or three different proteins.",
      "error"
    );

    enableComparisonActions(false);

    return;
  }

  const genes =
    rows.map(
      row => value(row, "Gene")
    );

  activeComparisonGenes =
    [...genes];

  renderSelectedComparisonGenes(rows);

  summary.innerHTML =
    comparisonSummaryHTML(rows);

  results.classList.remove(
    "empty-comparison"
  );

  results.innerHTML =
    comparisonMatrixHTML(rows)
    + comparisonProfilesHTML(rows);

  setComparisonStatus(
    `Comparing ${genes.join(", ")}.`,
    "success"
  );

  enableComparisonActions(true);

  if (options.updateURL !== false) {
    updateComparisonURL(genes);
  }

  if (options.scroll !== false) {
    document
      .getElementById("compare")
      .scrollIntoView({
        behavior: "smooth",
        block: "start"
      });
  }
}

function runSelectedComparison(
  options = {}
) {
  const selections =
    getComparisonSelections();

  const uniqueGenes =
    getUniqueComparisonGenes();

  if (selections.length < 2) {
    setComparisonStatus(
      "Select at least two proteins.",
      "error"
    );

    enableComparisonActions(false);

    return;
  }

  if (
    uniqueGenes.length
    !== selections.length
  ) {
    setComparisonStatus(
      "Select different proteins in each menu.",
      "error"
    );

    enableComparisonActions(false);

    return;
  }

  if (uniqueGenes.length > 3) {
    setComparisonStatus(
      "A maximum of three proteins can be compared.",
      "error"
    );

    enableComparisonActions(false);

    return;
  }

  const rows =
    getComparisonRowsFromGenes(
      uniqueGenes
    );

  if (
    rows.length
    !== uniqueGenes.length
  ) {
    setComparisonStatus(
      "One or more selected proteins could not be found.",
      "error"
    );

    enableComparisonActions(false);

    return;
  }

  renderProteinComparison(
    rows,
    options
  );
}

function comparisonFilename(genes) {
  const safeGenes =
    genes
      .map(
        gene =>
          gene.replace(
            /[^A-Za-z0-9_-]/g,
            ""
          )
      )
      .join("_vs_");

  return (
    `neuromisfoldome_atlas_comparison_`
    + `${safeGenes}_v1.csv`
  );
}

function downloadComparisonCSV() {
  if (
    activeComparisonGenes.length < 2
  ) {
    setComparisonStatus(
      "Run a comparison before downloading.",
      "error"
    );

    return;
  }

  const rows =
    getComparisonRowsFromGenes(
      activeComparisonGenes
    );

  const csv =
    Papa.unparse(
      rows,
      {
        columns: allBrowserColumns
      }
    );

  const blob =
    new Blob(
      [csv],
      {
        type:
          "text/csv;charset=utf-8;"
      }
    );

  const objectURL =
    URL.createObjectURL(blob);

  const link =
    document.createElement("a");

  link.href = objectURL;

  link.download =
    comparisonFilename(
      activeComparisonGenes
    );

  document.body.appendChild(link);
  link.click();
  link.remove();

  URL.revokeObjectURL(objectURL);

  showToast(
    `Downloaded comparison for `
    + `${activeComparisonGenes.join(", ")}`
  );
}

async function copyComparisonLink() {
  if (
    activeComparisonGenes.length < 2
  ) {
    setComparisonStatus(
      "Run a comparison before copying its link.",
      "error"
    );

    return;
  }

  const url =
    new URL(window.location.href);

  url.searchParams.set(
    "compare",
    activeComparisonGenes.join(",")
  );

  url.searchParams.delete("gene");

  try {
    await navigator.clipboard.writeText(
      url.toString()
    );

    showToast(
      "Comparison link copied"
    );
  } catch {
    window.prompt(
      "Copy this comparison link:",
      url.toString()
    );
  }
}

function clearComparison() {
  comparisonSelectIds.forEach(
    selectId => {
      const select =
        document.getElementById(selectId);

      if (select) {
        select.value = "";
      }
    }
  );

  activeComparisonGenes = [];

  const differenceToggle =
    document.getElementById(
      "showOnlyDifferences"
    );

  if (differenceToggle) {
    differenceToggle.checked = false;
  }

  document
    .getElementById(
      "comparisonSelectedProteins"
    )
    .innerHTML = "";

  syncComparisonOptions();
  enableComparisonActions(false);

  document
    .getElementById(
      "comparisonSummary"
    )
    .innerHTML = "";

  const results =
    document.getElementById(
      "comparisonResults"
    );

  results.classList.add(
    "empty-comparison"
  );

  results.innerHTML = `
    <p>
      The comparison matrix and evidence profiles
      will appear here.
    </p>
  `;

  setComparisonStatus(
    "Select at least two different proteins."
  );

  const url =
    new URL(window.location.href);

  url.searchParams.delete("compare");

  history.replaceState(
    {},
    "",
    url
  );
}

function setupComparisonControls() {
  comparisonSelectIds.forEach(
    selectId => {
      const select =
        document.getElementById(
          selectId
        );

      select?.addEventListener(
        "change",
        () => {
          syncComparisonOptions();

          setComparisonStatus(
            "Select two or three proteins, then run the comparison."
          );
        }
      );
    }
  );

  document
    .getElementById(
      "runComparisonBtn"
    )
    ?.addEventListener(
      "click",
      () => runSelectedComparison()
    );

  document
    .getElementById(
      "resetComparisonBtn"
    )
    ?.addEventListener(
      "click",
      clearComparison
    );

  document
    .getElementById(
      "downloadComparisonBtn"
    )
    ?.addEventListener(
      "click",
      downloadComparisonCSV
    );

  document
    .getElementById(
      "copyComparisonLinkBtn"
    )
    ?.addEventListener(
      "click",
      copyComparisonLink
    );

  document
    .getElementById(
      "showOnlyDifferences"
    )
    ?.addEventListener(
      "change",
      () => {
        if (
          activeComparisonGenes.length < 2
        ) {
          return;
        }

        const rows =
          getComparisonRowsFromGenes(
            activeComparisonGenes
          );

        renderProteinComparison(
          rows,
          {
            updateURL: false,
            scroll: false
          }
        );
      }
    );

  const selectedProteinContainer =
    document.getElementById(
      "comparisonSelectedProteins"
    );

  if (selectedProteinContainer) {
    selectedProteinContainer.addEventListener(
      "click",
      event => {
        const removeButton =
          event.target.closest(
            "button[data-remove-comparison-gene]"
          );

        if (
          !removeButton
          || !selectedProteinContainer.contains(
            removeButton
          )
        ) {
          return;
        }

        event.preventDefault();
        event.stopPropagation();

        const gene =
          removeButton.dataset
            .removeComparisonGene;

        if (gene) {
          removeGeneFromComparison(gene);
        }
      }
    );
  }
}

function openComparisonFromURL() {
  const compareParameter =
    new URLSearchParams(
      window.location.search
    ).get("compare");

  if (!compareParameter) {
    return;
  }

  const genes = [
    ...new Set(
      compareParameter
        .split(",")
        .map(
          gene =>
            gene.trim().toUpperCase()
        )
        .filter(Boolean)
    )
  ].slice(0, 3);

  if (genes.length < 2) {
    return;
  }

  const validGenes =
    genes.filter(
      gene =>
        atlasByGene.has(gene)
    );

  if (validGenes.length < 2) {
    setComparisonStatus(
      "The comparison URL did not contain at least "
      + "two valid Atlas genes.",
      "error"
    );

    return;
  }

  comparisonSelectIds.forEach(
    (selectId, index) => {
      const select =
        document.getElementById(selectId);

      if (select) {
        select.value =
          validGenes[index] || "";
      }
    }
  );

  syncComparisonOptions();

  const rows =
    getComparisonRowsFromGenes(
      validGenes
    );

  renderProteinComparison(
    rows,
    {
      updateURL: false,
      scroll: true
    }
  );
}


function updateStats(rows) {
  document
    .getElementById("stat-proteins")
    .textContent =
      rows.length;

  document
    .getElementById("stat-states")
    .textContent =
      uniqueSorted(
        rows,
        "Atlas state"
      ).length;

  document
    .getElementById("stat-actions")
    .textContent =
      uniqueSorted(
        rows,
        "Recommended action"
      ).length;
}

function openGeneFromURL() {
  const gene =
    new URLSearchParams(
      window.location.search
    ).get("gene");

  if (!gene) {
    return;
  }

  const row =
    atlasByGene.get(
      gene.toUpperCase()
    );

  if (row) {
    renderGeneCard(
      row,
      { scroll: true }
    );
  }
}

async function initializeBrowser() {
  setLoadingStatus(
    "Loading NeuroMisfoldome Atlas v1..."
  );

  try {
    const [
      rows,
      dictionaryRows,
      metadata
    ] = await Promise.all([
      parseCSV(DATA_PATH),
      parseCSV(DICTIONARY_PATH),
      loadJSON(METADATA_PATH)
    ]);
    const overlayResults = await Promise.allSettled([
      parseCSV(EXPRESSION_CONTEXT_PATH),
      parseCSV(DISEASE_CONTEXT_PATH)
    ]);
    const expressionRows =
      overlayResults[0].status === "fulfilled"
        ? overlayResults[0].value
        : [];
    const diseaseRows =
      overlayResults[1].status === "fulfilled"
        ? overlayResults[1].value
        : [];
    if (overlayResults[0].status !== "fulfilled") {
      console.warn(
        "Human neural-expression context could not be loaded. The core Atlas browser remains available.",
        overlayResults[0].reason
      );
    }
    if (overlayResults[1].status !== "fulfilled") {
      console.warn(
        "Disease-relevant neuronal context could not be loaded. The core Atlas browser remains available.",
        overlayResults[1].reason
      );
    }

    atlasRows =
      rows.filter(
        row =>
          value(row, "Gene", "") !== ""
      );

    allBrowserColumns =
      Object.keys(
        atlasRows[0] || {}
      );

    atlasByGene =
      new Map(
        atlasRows.map(row => [
          value(row, "Gene").toUpperCase(),
          row
        ])
      );

    expressionByGene =
      new Map(
        expressionRows.map(row => [
          String(row.gene_symbol || "").trim().toUpperCase(),
          row
        ])
      );

    diseaseContextByGene = new Map();
    diseaseRows.forEach(row => {
      const gene =
        String(row.gene_symbol || "").trim().toUpperCase();
      if (!gene) {
        return;
      }
      if (!diseaseContextByGene.has(gene)) {
        diseaseContextByGene.set(gene, []);
      }
      diseaseContextByGene.get(gene).push(row);
    });

    const missingExpressionGenes =
      [...atlasByGene.keys()].filter(
        gene => !expressionByGene.has(gene)
      );

    if (
      expressionByGene.size !== 34
      || missingExpressionGenes.length !== 0
    ) {
      console.warn(
        "Human neural-expression context is unavailable or incomplete. The core Atlas browser remains operational."
      );
      expressionByGene = new Map();
    }

    if (diseaseRows.length !== 43) {
      console.warn(
        "Disease-relevant neuronal context is unavailable or incomplete. The core Atlas browser remains operational."
      );
      diseaseContextByGene = new Map();
    }

    dictionaryMap =
      new Map(
        dictionaryRows.map(row => [
          row.column_name,
          row
        ])
      );

    releaseMetadata = metadata;

    populateFilter(
      "filterDisease",
      atlasRows,
      "Disease class"
    );

    populateFilter(
      "filterState",
      atlasRows,
      "Atlas state"
    );

    populateFilter(
      "filterAction",
      atlasRows,
      "Recommended action"
    );

    populateFilter(
      "filterCohort",
      atlasRows,
      "Cohort status"
    );

    populateComparisonSelectors(
      atlasRows
    );

    updateStats(atlasRows);
    renderOverview(atlasRows);
    renderReleaseMetadata(releaseMetadata);
    buildTable(atlasRows);
    applyDictionaryTooltips();
    setupControls();
    setupInfoTooltips();
    setupComparisonControls();
    applyFiltersFromURL();
    openGeneFromURL();
    openComparisonFromURL();

    updateFilterSummary();

    setLoadingStatus(
      "NeuroMisfoldome Atlas v1 loaded.",
      "success"
    );

  } catch (error) {
    console.error(error);

    const message =
      error?.message
      || "Unknown browser initialization error.";

    setLoadingStatus(
      `Could not initialize the Atlas browser. ${message}`,
      "error"
    );
  }
}

document.addEventListener(
  "DOMContentLoaded",
  initializeBrowser
);
