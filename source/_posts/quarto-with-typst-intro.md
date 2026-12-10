---
title: "Getting Started with Quarto and Typst: Fast, Modern PDFs Without LaTeX"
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

## Why Quarto + Typst?

- **Zero extra runtime setup:** Quarto bundles the Typst CLI out of the box — no TeX Live or TinyTeX needed.
- **Instant builds:** Typst compiles incrementally in milliseconds, making `quarto preview` feel like live-reloading a web page.
- **Readable styling:** Instead of dense LaTeX preambles, you configure margins, fonts, and numbering right in YAML (or clean Typst syntax).
- **Code + prose together:** Embed Python or R code chunks whose tables, plots, and outputs render straight into the PDF.

---

## 1. Install Quarto

Install the Quarto CLI for your OS:

### Windows (`winget`)

```powershell
winget install Posit.Quarto
```

### macOS (Homebrew)

```bash
brew install --cask quarto
```

### Linux (Ubuntu / Debian)

```bash
wget https://quarto.org/download/latest/quarto-linux-amd64.deb
sudo apt install ./quarto-linux-amd64.deb
```

*(Optional)* If you also want the standalone `typst` CLI outside Quarto:

```bash
# Windows: winget install typst
# macOS:   brew install typst
# Rust:    cargo install typst-cli
```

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

## 4. Embedding Executable Code & Raw Typst

Because it is still Quarto, you can mix executable Python (or R) blocks with Typst styling:

````markdown
```{python}
#| echo: false
passed = 148
total = 150
print(f"Executed {total} test cases ({passed / total:.1%} pass rate).")
```
````

When you need custom Typst layout (like a colored callout box or multi-column block), wrap it in a raw `{=typst}` fence:

````markdown
```{=typst}
#rect(
  fill: rgb("#f3f0ff"),
  stroke: rgb("#7047f5"),
  inset: 10pt,
  radius: 4pt,
)[
  *Tip:* Typst syntax inside raw blocks passes straight to the Typst engine.
]
```
````

---

## 5. Using Community Typst Templates

Quarto makes it easy to start from pre-built Typst templates (such as IEEE papers, posters, or letters):

```bash
quarto use template quarto-ext/typst-templates/ieee
```

Or scaffold your own reusable Typst format extension with:

```bash
quarto create extension format
```

Select `typst` as the base format when prompted, and you can share consistent PDF styling across all your projects.
