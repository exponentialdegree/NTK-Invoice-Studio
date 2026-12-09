# NTK Invoice Studio Personal Edition 2.2.1

TKT-STUDIO-004A corrective review candidate. The extracted 2.2.0 source corresponding to the accepted 004 review is the baseline for this pass. The accepted review ZIP is preserved unchanged; no historical ZIP or master copy is required. Read `FEATURES.md`, `docs/TKT-STUDIO-004A-CORRECTIONS.md` and `HANDOFFS/TKT-STUDIO-004A-FINAL-CORRECTIVE-HANDOFF.md`. Current deployment instructions are in `docs/DEPLOYMENT.md`. Earlier production handoffs are dated historical evidence, not proof that this candidate is deployed.

Private verified-Google-only Studio; static same-origin PWA, IndexedDB local-first records and explicit manual Firestore synchronization on Firebase Spark. No paid backend or cloud file storage.

## Local verification

```sh
npm ci --ignore-scripts --no-audit --no-fund
node tools/setup-test.mjs
node tools/report-totals.mjs
```

Node >=20, Java 21 and the declared Playwright Chromium runtime are required. Tests use synthetic `demo-*` Auth/Firestore/Hosting emulators on ports 9299/8280/5200. Test setup refuses to overwrite production config. Review ZIPs omit machine-local `firebase-config.js`; they include the configuration example and lockfile. Generated fixtures and screenshots stay inside the project.

Pinned export libraries are already bundled locally under `vendor/exports/`. Rebuild only when changing a dependency with `npm run build:exports`. Structural UBL validation is `python tools/validate-ubl.py` with lxml, available in the Codex bundled Python; official test-only XSDs are included for offline validation.

`npm run package:review` creates only `REVIEW_PACKAGES/NTK-Invoice-Studio-TKT-STUDIO-004A-FINAL-CORRECTIVE-review.zip`, with exhaustive SHA-256 manifest and an external archive hash. It does not deploy or promote a master. Verify and clean-extract the candidate inside this project before handing it to independent ChatGPT audit.

## If another tab blocks an update

Save any work in other Invoice Studio tabs or installed-app windows, then close them. Keep the tab showing the instructions open; it will continue automatically once the local database can be updated. Do not clear browser data.

If a running tab says another tab updated Invoice Studio, that old tab stops accepting edits and releases its database connection. Committed records stay on the device. If you were editing an invoice, quotation or other document draft, use **Download draft copy** before reloading. The JSON is a reference for recovering unsaved text manually, not a restorable database backup.

## Future authorized release

Target only the existing `ntk-invoice-studio`, management account `trotipac@gmail.com`, canonical workspace `ntk-invoice-studio`. `ntk-api-tester` is prohibited. Freshly verify Spark/no billing, current Google-only providers and protected production configuration before any separately authorized deployment. Preserve existing membership/data and take a rollback backup.

```sh
node tools/deployment-gate.mjs --project ntk-invoice-studio
node tools/stage-hosting.mjs
```

Hosting uses an explicit 37-file public dependency allowlist. Staging strips local emulator/QA paths and refuses foreign configuration. Changed Rules require the full emulator gate and an authorized Rules release before Hosting. A local gate grants no deployment authority and proves no live account/billing state.

The existing production bootstrap was already completed; preserve its membership and data. The atomic first-user bootstrap remains part of the governance design for an empty datastore. Later users remain Pending until audited approval. Users may edit only their own safe profile fields. No self-role/status changes; last active Super Admin protection remains. This ticket grants no deployment, billing, infrastructure or GitHub publishing authority.
