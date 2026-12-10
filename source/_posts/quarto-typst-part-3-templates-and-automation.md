---
title: "Quarto + Typst (Part 3): Custom Format Extensions, Projects, and CI/CD Automation"
date: 2026-12-09 22:10:00
tags:
  - quarto
  - typst
  - github-actions
  - ci-cd
  - templates
categories:
  - tools
  - publishing
---

In Parts 1 and 2 we covered installing Quarto + Typst and building parameterized, data-driven PDFs. Now let's package a **reusable custom Typst format extension**, organize multi-document projects, and automate PDF builds with **GitHub Actions**.

> **Series Index:**
> - [Part 1: Installation, Setup, and Your First PDF](/blog/2026/12/10/quarto-with-typst-intro/)
> - [Part 2: Styling, Parameterized Reports, Python/R Data Pipelines, and Cross-References](/blog/2026/12/10/quarto-typst-part-2-styling-and-code/)
> - **Part 3 (this post):** Custom Typst Format Extensions, Multi-Document Projects, and GitHub Actions CI/CD

---

## 1. Create a Custom Typst Format Extension

Instead of copying YAML headers and `#set page(...)` blocks into every `.qmd` file, scaffold a reusable Quarto format extension:

```bash
quarto create extension format
```

When prompted, choose **`typst`** as the base format and give your extension a name (for example, `acme-report`). Quarto generates a clean extension directory:

```text
_extensions/
  acme-report/
    _extension.yml
    typst-template.typ
    typst-show.typ
```

### `_extension.yml`
Defines the format name (`acme-report-typst`) and default Typst partials:

```yaml
title: Acme Report
author: Marco Guido
version: 1.0.0
quarto-required: ">=1.5.0"
contributes:
  formats:
    typst:
      papersize: us-letter
      margin:
        x: 20mm
        y: 22mm
      template-partials:
        - typst-template.typ
        - typst-show.typ
```

### `typst-template.typ`
Contains your pure Typst `#let article(...)` function defining cover styling, fonts, accent colors, and headers/footers:

```typst
#let article(
  title: none,
  authors: none,
  date: none,
  body,
) = {
  set page(paper: "us-letter", margin: (x: 20mm, y: 22mm))
  set text(font: "Inter", size: 10.5pt)

  if title != none {
    block(below: 14pt)[
      #text(size: 20pt, weight: "bold", fill: rgb("#1e1b4b"))[#title]
      #v(4pt)
      #if date != none {
        text(size: 9pt, fill: luma(110))[#date]
      }
      #line(length: 100%, stroke: 1.5pt + rgb("#7047f5"))
    ]
  }

  body
}
```

### `typst-show.typ`
Connects Quarto's YAML metadata (`$title$`, `$date$`, etc.) to your `#article(...)` function:

```typst
#show: doc => article(
  $if(title)$title: [$title$],$endif$
  $if(date)$date: [$date$],$endif$
  doc,
)
```

Now any document in your repo can use your branded layout in one line:

```yaml
---
title: "Q4 Test Architecture Review"
date: today
format: acme-report-typst
---
```

---

## 2. Multi-Document Projects & Books (`_quarto.yml`)

When you have multiple chapters or reports sharing one configuration, add a `_quarto.yml` at the project root:

```yaml
project:
  type: book
  output-dir: _output

book:
  title: "Engineering Playbook"
  author: "Marco Guido"
  chapters:
    - index.qmd
    - testing-strategy.qmd
    - release-checklist.qmd

format:
  typst:
    toc: true
    section-numbering: "1.1"
```

Run `quarto render` in that folder and Quarto compiles all chapters into a single unified Typst PDF inside `_output/`.

---

## 3. Automate PDF Builds with GitHub Actions

Because Typst needs no LaTeX installation, CI builds finish in **seconds**. Add `.github/workflows/build-pdf.yml`:

```yaml
name: Build Quarto Typst PDFs

on:
  push:
    branches: [main]
  workflow_dispatch:

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Set up Quarto
        uses: quarto-dev/quarto-actions/setup@v2

      - name: Set up Python
        uses: actions/setup-python@v5
        with:
          python-version: "3.12"

      - name: Install Python deps
        run: pip install matplotlib papermill

      - name: Render PDF
        uses: quarto-dev/quarto-actions/render@v2

      - name: Upload PDF artifact
        uses: actions/upload-artifact@v4
        with:
          name: compiled-pdfs
          path: _output/*.pdf
```

Every push to `main` automatically executes your Python code, compiles the Typst PDFs, and attaches them as downloadable build artifacts (or publishes them to GitHub Releases).
