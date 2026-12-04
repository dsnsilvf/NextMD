# Browser verification: environments, substitutions and what each result means

## Environments
| Environment | Chromium | Firefox | WebKit | Status |
|---|---|---|---|---|
| **A. Local dev machine** (CachyOS, Playwright 1.65.2 browsers: Chromium 1248, Firefox 1572, WebKit 2388) | native | native | **not native**: WPE MiniBrowser with substituted system libraries (below) | used during development |
| **B. Official Playwright image** `mcr.microsoft.com/playwright:v1.65.2-noble` (Ubuntu 24.04, the OS Playwright supports), run with `scripts/browsers-docker.sh` | official | official | **official, no substitutions** | the supported-condition result; log: `docs/phase-2.6/browsers-docker.log` |
| **C. CI** (`.github/workflows/browsers.yml`, `ubuntu-24.04`, `npx playwright install --with-deps`) | official | official | official | reproducible workflow (not executed from this machine: no GitHub runner here) |

**Only B and C count as verification under supported conditions.** Results from A for WebKit must not be presented as equivalent to native verification.

## Exactly what was substituted in environment A (WebKit)
The host (CachyOS) ships ICU 78.3, libxml2 2.15.4 (`libxml2.so.16`) and libjxl 0.13, but Playwright's WebKit build links against ICU 74, `libxml2.so.2` and libjxl 0.8. Files placed in `~/.cache/ms-playwright/webkit-2388/minibrowser-wpe/sys/lib/` (the directory Playwright puts first on the library path):

| file | what it is | notes |
|---|---|---|
| `libicudata/i18n/uc/io/tu/test.so.74.2` | **real** ICU 74.2 binaries taken from Ubuntu 24.04 (noble) packages | not placeholders; sha256 `bcc988c2…`, `87074a0b…`, `ddc5bb9c…` (data, i18n, uc) |
| `libxml2.so.2` → `libxml2.so.2.9.14` | **real** libxml2 2.9.14 from Ubuntu noble | sha256 `209e941b…` |
| `libjxl.so.0.8.2`, `libbacktrace.so.0.0.0`, `libbrotli*`, `libsoup-3.0` | libraries **bundled by Playwright itself** (not substituted) | |
Earlier notes called some of these "stubs": the accurate description is *real libraries from another distribution release, loaded alongside the system's ICU 78 / libxml2.so.16 that other system libraries (harfbuzz-icu) pull in* — i.e. **two ICU versions coexist in one process** (versioned symbols prevent clashes, but this is unsupported). Behaviours that could differ from a native WebKit: `Intl`/locale data and collation, Unicode property/segmentation data, text shaping via harfbuzz-icu, XML/XSLT parsing, JPEG XL decoding, font fallback. The NextMD suites exercise none of these directly (no Intl-sensitive assertions, no XML, no JXL) but that absence is not proof of equivalence. Origin of the Ubuntu packages is not recorded in the repository (downloaded manually); the hashes above identify the files.

## Result of environment B
See the table in `docs/phase-2.6/ci-final.md` (copied from `browsers-docker.log` after the final run).
