---
title: "Quarto + Typst (Part 1): Installation, Setup, and Your First PDF"
date: 2026-12-09 21:50:00
tags:
  - quarto
  - typst
  - markdown
  - pdf
  - documentation
categories:
  - tools
  - publishing
---

If you have ever built technical reports, notes, or papers with Markdown, you have probably hit the classic bottleneck: **LaTeX**. Installing a full TeX distribution takes gigabytes of disk space, and compiling a medium-sized document can take several seconds (or fail with cryptic macro errors).

**Quarto** paired with **Typst** solves that cleanly. Quarto gives you reproducible Markdown documents with executable code blocks (Python, R, Julia, Observable), and **Typst** compiles them into crisp, publication-ready PDFs in **milliseconds** — with zero LaTeX installation required.

> **Series Index:**
> - **Part 1 (this post):** Installation (Windows, macOS Homebrew, Linux), setup, and your first PDF
> - [Part 2: Styling, Parameterized Reports, Python/R Data Pipelines, and Cross-References](/blog/2026/12/10/quarto-typst-part-2-styling-and-code/)
> - [Part 3: Custom Typst Format Extensions, Multi-Document Projects, and GitHub Actions CI/CD](/blog/2026/12/10/quarto-typst-part-3-templates-and-automation/)

## Why Quarto + Typst?

- **Zero extra runtime setup:** Quarto bundles the Typst CLI out of the box — no TeX Live or TinyTeX needed.
- **Instant builds:** Typst compiles incrementally in milliseconds, making `quarto preview` feel like live-reloading a web page.
- **Readable styling:** Instead of dense LaTeX preambles, you configure margins, fonts, and numbering right in YAML (or clean Typst syntax).
- **Code + prose together:** Embed Python or R code chunks whose tables, plots, and outputs render straight into the PDF.

---

## 1. Install Quarto (and Homebrew Formula vs. Cask)

### macOS (Homebrew)

There is **no Homebrew formula** for `quarto` — it is published as a **Homebrew Cask** (`quarto` cask). Meanwhile, standalone `typst` **is** an official **Homebrew Formula**:

```bash
# Install Quarto (includes bundled Typst engine) via Homebrew Cask
brew install --cask quarto

# (Optional) Install standalone Typst CLI via Homebrew Formula
brew install typst
```

*(Using `--cask` for Quarto is required because `brew install quarto` without `--cask` will not find a core formula.)*

### Windows (`winget`)

```powershell
winget install Posit.Quarto

# Optional standalone Typst CLI
winget install typst
```

### Linux (Ubuntu / Debian)

```bash
wget https://quarto.org/download/latest/quarto-linux-amd64.deb
sudo apt install ./quarto-linux-amd64.deb
```

*(Optional standalone Typst on Linux via Cargo: `cargo install typst-cli`, or grab the prebuilt binary from Typst's GitHub Releases.)*

### Verify the Installation

Open a new terminal and run:

```bash
quarto --version
quarto check
```

---

## 2. Create Your First Quarto + Typst Document

Create a file named `report.qmd` and set `format: typst` in the YAML front matter:

```markdown
---
title: "Test Automation Summary"
author: "Marco Guido"
date: today
format:
  typst:
    toc: true
    section-numbering: "1.1.a"
    papersize: "us-letter"
    margin:
      x: 20mm
      y: 22mm
    mainfont: "Inter"
    fontsize: "10.5pt"
---

## Overview

This PDF was compiled with **Quarto** and **Typst**—no LaTeX required.

## Key Metrics

| Suite | Pass Rate | Duration |
| :--- | :--- | :--- |
| API Regression | 99.4% | 1m 42s |
| UI Smoke | 100% | 38s |
```

---

## 3. Render and Live-Preview

Compile `report.qmd` into `report.pdf`:

```bash
quarto render report.qmd
```

Or start a live-reload preview while you edit:

```bash
quarto preview report.qmd
```

Every time you save `report.qmd`, Quarto re-renders the PDF almost instantaneously.

---

## Next Up

In **[Part 2](/blog/2026/12/10/quarto-typst-part-2-styling-and-code/)**, we move beyond basic Markdown: multi-column Typst layouts, custom headers/footers, parameterized reports (`-P`), executable Python charts, and cross-references (`@fig-...`, `@tbl-...`, BibTeX citations).
