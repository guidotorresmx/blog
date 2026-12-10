---
title: "How to Create a Homebrew Formula (with a Quarto Formula Example)"
date: 2026-12-09 22:15:00
tags:
  - homebrew
  - quarto
  - macos
  - linux
  - cli
categories:
  - tools
  - devops
---

In [Part 1 of the Quarto + Typst series](/blog/2026/12/10/quarto-with-typst-intro/), we saw that **Typst** has an official Homebrew **formula** (`brew install typst`), whereas **Quarto** is only distributed in Homebrew as a **cask** (`brew install --cask quarto`).

If you want to distribute your own CLI tool via Homebrew — or package a tool like Quarto as a **custom Homebrew Formula** for both macOS and Linux inside your own **tap** — here is how to build one from scratch.

---

## Formula vs. Cask in Homebrew

- **Formula (`Formula/<name>.rb`):** A Ruby class inheriting from `Formula` that installs CLI tools/libraries into Homebrew's `Cellar` (`/opt/homebrew/Cellar` or `/home/linuxbrew/.linuxbrew/Cellar`) and links binaries into `bin/`. Works on **macOS and Linux**.
- **Cask (`Casks/<name>.rb`):** Installs prebuilt macOS GUI apps or `.pkg`/`.dmg` bundles (macOS-only).

---

## 1. Set Up Your Homebrew Tap

Homebrew taps are plain GitHub repositories named `homebrew-<tapname>` (for example, `github.com/guidotorresmx/homebrew-tap`). Users can then install formulas from it with:

```bash
brew tap guidotorresmx/tap
brew install quarto
```

Create the repo structure locally:

```bash
mkdir -p homebrew-tap/Formula
cd homebrew-tap
git init
```

*(You can also scaffold a template formula directly with `brew create <tarball-url>`.)*

---

## 2. Compute the Release `sha256`

Homebrew verifies every download against its SHA-256 checksum. Grab the checksum for the release tarballs (here using Quarto `v1.11.9` from `quarto-dev/quarto-cli`):

```bash
curl -sL https://github.com/quarto-dev/quarto-cli/releases/download/v1.11.9/quarto-1.11.9-macos.tar.gz | shasum -a 256
curl -sL https://github.com/quarto-dev/quarto-cli/releases/download/v1.11.9/quarto-1.11.9-linux-amd64.tar.gz | shasum -a 256
curl -sL https://github.com/quarto-dev/quarto-cli/releases/download/v1.11.9/quarto-1.11.9-linux-arm64.tar.gz | shasum -a 256
```

---

## 3. Complete `Formula/quarto.rb` Example

Save this as `Formula/quarto.rb`. Notice how it:
- Supports **macOS** (`on_macos`) and **Linux x86_64 / ARM64** (`on_linux`)
- Installs the full self-contained bundle into `libexec` (so Quarto's bundled Deno, Pandoc, and Typst stay isolated)
- Exposes `quarto` in Homebrew's `bin/` via `bin.install_symlink`
- Includes a real `test do` block that verifies `quarto --version` and renders a `.qmd` file

```ruby
class Quarto < Formula
  desc "Open-source scientific and technical publishing system"
  homepage "https://quarto.org/"
  version "1.11.9"
  license "GPL-2.0-or-later"

  on_macos do
    url "https://github.com/quarto-dev/quarto-cli/releases/download/v#{version}/quarto-#{version}-macos.tar.gz"
    sha256 "REPLACE_WITH_MACOS_SHA256"
  end

  on_linux do
    on_intel do
      url "https://github.com/quarto-dev/quarto-cli/releases/download/v#{version}/quarto-#{version}-linux-amd64.tar.gz"
      sha256 "REPLACE_WITH_LINUX_AMD64_SHA256"
    end

    on_arm do
      url "https://github.com/quarto-dev/quarto-cli/releases/download/v#{version}/quarto-#{version}-linux-arm64.tar.gz"
      sha256 "REPLACE_WITH_LINUX_ARM64_SHA256"
    end
  end

  def install
    libexec.install Dir["*"]
    bin.install_symlink libexec/"bin/quarto"
  end

  test do
    assert_match version.to_s, shell_output("#{bin}/quarto --version")

    (testpath/"hello.qmd").write <<~EOS
      ---
      title: "Homebrew Test"
      format: html
      ---
      Hello from Quarto.
    EOS

    system bin/"quarto", "render", "hello.qmd"
    assert_predicate testpath/"hello.html", :exist?
  end
end
```

---

## 4. Test, Audit, and Publish Locally

Before pushing your tap to GitHub, validate the formula on your machine:

```bash
# Install directly from your local formula file
brew install --build-from-source ./Formula/quarto.rb

# Run the `test do` block
brew test quarto

# Check Homebrew style & lint rules
brew audit --strict ./Formula/quarto.rb
```

Once `brew test` and `brew audit` pass, commit and push `homebrew-tap` to GitHub:

```bash
git add Formula/quarto.rb
git commit -m "Add quarto 1.11.9 formula"
git push -u origin main
```

Now anyone (on macOS or Linux) can install it with:

```bash
brew install guidotorresmx/tap/quarto
```
