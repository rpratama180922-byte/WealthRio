# WealthRio — Google Cloud Run deployment

## Why this deployment configuration exists

The Express Quant routes invoke `python/backtester.py` and `python/quant_cli.py`
with Node.js `child_process.spawn()`. A Node-only deployment does not guarantee
that a Python executable exists. This repository now includes a Dockerfile that
installs Python 3 in the same Cloud Run container as Node.js, preserving the
existing route contracts and Python calculation engines.

Gemini requests already execute server-side through `@google/genai` and read
`GEMINI_API_KEY` from the server environment. The key must be configured on
the deployed Cloud Run service; a key available only in the AI Studio preview
is not automatically available to the production revision.

## Deploy

1. Select the Google Cloud project and enable Cloud Run, Cloud Build and Secret
   Manager APIs.
2. Create a Secret Manager secret named `GEMINI_API_KEY`, then add the Gemini
   API key as secret version 1. Do not commit the key to Git or put it in a
   `VITE_*` frontend variable.
3. Ensure the Cloud Run service identity has `Secret Manager Secret Accessor`
   permission for that secret.
4. From the repository root, deploy the service:

```bash
gcloud run deploy wealthrio \
  --source . \
  --region asia-southeast2 \
  --allow-unauthenticated \
  --update-env-vars NODE_ENV=production,PYTHON_BIN=python3 \
  --update-secrets GEMINI_API_KEY=GEMINI_API_KEY:1
```

Secret version 1 is pinned in the command below; update the version number when rotating the key. The use of `--update-env-vars` and `--update-secrets` preserves other existing service variables and secrets.

Keep the application's existing database and authentication environment
variables configured on the Cloud Run service. In particular, preserve the
production values required by the current database adapter (for example
`DATABASE_URL` or the existing `SQL_*` settings). Do not replace existing
variables when updating the service.

If this project is deployed from Google AI Studio's Build/Deploy workflow,
confirm that the deployed Cloud Run revision is built from this repository
and that it uses this Dockerfile. The AI Studio preview's Secrets panel and
the Cloud Run service's runtime secrets are separate configurations.

## Verify after deployment

Open:

- `https://YOUR_CLOUD_RUN_URL/api/ping` — confirms the Express server responds.
- `https://YOUR_CLOUD_RUN_URL/api/runtime/health` — confirms the deployed
  container can import the Python backtesting modules and reports whether the
  Gemini key is configured. The endpoint reports only a boolean, never the key.

Expected runtime health fields:

- `runtime.quantEngineReady: true`
- `runtime.pythonVersion` contains the installed Python version.
- `integrations.geminiConfigured: true`

Then test from the actual Chrome production URL:

1. Run a small backtest from Backtesting Lab.
2. Confirm the request reaches the Express API and returns actual engine output.
3. Test Gemini Daily Brief / Financial Copilot.
4. If Gemini reports an API error, inspect Cloud Run logs for the provider status
   (invalid key, quota, model availability, or timeout).

## Important limitations

- This deployment keeps Python and Express in one Cloud Run container for a
  minimal migration. It does not require browser-side Python or a separate
  Python microservice.
- Long-running optimization, Monte Carlo and large universe jobs may need a
  persistent queue/worker and database-backed job state before scaling to
  multiple Cloud Run instances. The current in-memory job map is not durable.
- A successful image build is not proof of a successful live deployment. Verify
  the deployed revision and endpoints after deployment.
