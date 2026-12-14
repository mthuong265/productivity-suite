# Release & Remote Update Guide (GitHub Releases)

Productivity Suite supports **1-click Remote Updates** for both the **App Core** (`.deb` via `pkexec apt install` + `SHA-256` verification, and `.AppImage` atomic swap) and **Extensions** (Zero-Restart zip install from `extensions-registry.json`).

---

## 1. Configure `OWNER/REPO`
Because this workspace does not have a `.git` remote configured yet, update `OWNER/REPO` in:
1. `productivity-suite/app/src-tauri/tauri.conf.json` → `plugins.updater.endpoints`
2. `productivity-suite/extensions-registry.json` → `zip_url` entries
3. In-app **Settings (`Ctrl+,`) → Updates (GitHub Releases) → GitHub Repo (`OWNER/REPO`)**

---

## 2. Generate Tauri Signing Keys (for `.AppImage` + `.sig`)
```bash
npx @tauri-apps/cli signer generate -w ~/.tauri/productivity-suite.key
```
1. Copy the generated **public key** into `productivity-suite/app/src-tauri/tauri.conf.json` → `plugins.updater.pubkey`.
2. Add GitHub Repository Secrets:
   - `TAURI_SIGNING_PRIVATE_KEY`: contents of `~/.tauri/productivity-suite.key`
   - `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`: your key password

---

## 3. Publish a New App Release
1. Bump `"version"` in `productivity-suite/app/src-tauri/Cargo.toml` and `tauri.conf.json`.
2. Commit and push a version tag:
   ```bash
   git tag v2.10.0 && git push origin v2.10.0
   ```
3. `.github/workflows/release.yml` automatically builds `.deb`, `.AppImage` (signed `.sig`), `SHA256SUMS.txt`, and `latest.json`, then publishes them to GitHub Releases.

---

## 4. Publish an Extension Update (Zero-Restart)
1. Bump `"version"` in the extension's `manifest.json`.
2. Zip the extension folder and compute its SHA-256:
   ```bash
   zip -r -X pocket-pet.zip pocket-pet/
   sha256sum pocket-pet.zip
   ```
3. Upload `pocket-pet.zip` to a GitHub Release (e.g. `ext-pocket-pet-v2.1.0`) and update `productivity-suite/extensions-registry.json` on `main`.
4. Users click **Update** in **Settings → Updates** — the extension reloads live without restarting Productivity Suite and without touching `~/.local/share/productivity-suite/`.
