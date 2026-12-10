---
title: "Quarto + Typst (Part 2): Advanced Layout, Parameterized Reports, and Code Pipelines"
date: 2026-12-09 22:00:00
tags:
  - quarto
  - typst
  - python
  - data-science
  - pdf
categories:
  - tools
  - publishing
---

Once you have Quarto and Typst generating basic PDFs, the real power comes from combining **Typst's programmable layout** with **Quarto's executable code pipelines** and **cross-referencing system**.

> **Series Index:**
> - [Part 1: Installation, Setup, and Your First PDF](/blog/2026/12/10/quarto-with-typst-intro/)
> - **Part 2 (this post):** Styling, Parameterized Reports, Python/R Data Pipelines, and Cross-References
> - [Part 3: Custom Typst Format Extensions, Multi-Document Projects, and GitHub Actions CI/CD](/blog/2026/12/10/quarto-typst-part-3-templates-and-automation/)

---

## 1. Typst Layout Control from YAML & Raw Blocks

You can inject Typst rules directly at the top of your document using `include-in-header` (or raw `{=typst}` blocks anywhere in the body) to customize page headers, footers, page numbers, and multi-column sections.

```yaml
---
title: "Weekly QA & Reliability Report"
format:
  typst:
    papersize: "us-letter"
    margin:
      x: 18mm
      y: 22mm
    include-in-header:
      text: |
        #set page(
          header: context {
            if counter(page).get().first() > 1 [
              #set text(size: 8.5pt, fill: luma(120))
              guidotorres.mx · Weekly QA Report #h(1fr) #counter(page).display("1 / 1", both: true)
            ]
          },
          footer: [
            #set text(size: 8pt, fill: luma(130))
            Generated with Quarto + Typst #h(1fr) Confidential
          ]
        )
---
```

For multi-column callouts or side-by-side summaries inside the body, drop into a raw Typst fence:

````markdown
```{=typst}
#columns(2, gutter: 14pt)[
  #rect(fill: rgb("#f3f0ff"), stroke: rgb("#7047f5"), inset: 10pt, radius: 4pt)[
    *Build Stability:* 99.4% pass rate across 150 automated tests.
  ]
  #colbreak()
  #rect(fill: rgb("#fff1ee"), stroke: rgb("#f58a78"), inset: 10pt, radius: 4pt)[
    *Action Item:* Flaky checkout retry under investigation (`QA-412`).
  ]
]
```
````

---

## 2. Parameterized Reports (`params` + `-P`)

Parameterized `.qmd` files let you generate different PDFs (per environment, client, or date range) from the exact same template.

Declare defaults under `params:` in YAML, then override them from the CLI with `-P`:

````markdown
---
title: "Release Readiness Report"
params:
  env: "staging"
  release: "v2.4.0"
format: typst
---

```{python}
#| echo: false
print(f"**Target Environment:** `{params['env']}` · **Release:** `{params['release']}`")
```
````

Render different variants in a loop or CI pipeline:

```bash
quarto render release-report.qmd -P env:production -P release:v2.4.1 -o release-prod.pdf
```

*(Note: for Python engines using Jupyter, `papermill` handles parameter injection — install it with `pip install papermill` if you haven't already.)*

---

## 3. Executable Figures & Dynamic Tables

Quarto lets you label code cells with `#| label: fig-...` or `#| label: tbl-...` so you can reference them in prose with `@fig-...` and `@tbl-...`, and Typst automatically numbers them.

````markdown
See @fig-latency for the p95 response time trend across builds.

```{python}
#| label: fig-latency
#| fig-cap: "API p95 latency (ms) across the last 5 builds."
#| echo: false
import matplotlib.pyplot as plt

builds = ["b101", "b102", "b103", "b104", "b105"]
p95_ms = [142, 138, 129, 121, 118]

fig, ax = plt.subplots(figsize=(6, 2.6))
ax.plot(builds, p95_ms, marker="o", color="#7047f5", linewidth=2)
ax.set_ylabel("p95 (ms)")
ax.grid(alpha=0.25)
plt.tight_layout()
plt.show()
```
````

For dynamically generated Markdown tables from Python, set `#| output: asis`:

````markdown
```{python}
#| label: tbl-suites
#| tbl-cap: "Automated test suite breakdown."
#| echo: false
#| output: asis

rows = [
    ("API Smoke", 42, "100%"),
    ("E2E Checkout", 68, "98.5%"),
    ("Perf Baseline", 40, "100%"),
]
print("| Suite | Cases | Pass Rate |")
print("| :--- | ---: | ---: |")
for name, count, rate in rows:
    print(f"| {name} | {count} | {rate} |")
```
````

---

## 4. Citations & Equations

Typst natively processes BibTeX (`.bib`) and CSL styles through Quarto's citation engine:

```yaml
---
bibliography: references.bib
csl: ieee.csl
format: typst
---
```

Then cite anywhere with `[@knuth1984literate]` and include standard LaTeX math (`$E = mc^2$` or `$$...$$`), which Quarto + Typst converts cleanly into native Typst math equations.

---

## Next Up

In **[Part 3](/blog/2026/12/10/quarto-typst-part-3-templates-and-automation/)**, we build a **reusable custom Typst format extension** (`_extension.yml`, `typst-template.typ`, `typst-show.typ`), organize multi-document Quarto books/projects, and automate PDF builds in **GitHub Actions**.
