# Tomato Live

[![Frontend](https://github.com/MayankKandpal03/tomato-frontend/actions/workflows/ci.yml/badge.svg)](https://github.com/MayankKandpal03/tomato-frontend/actions/workflows/ci.yml)

Tomato Live is the React and TypeScript client for [Tomato Live Dispatch](https://github.com/MayankKandpal03/tomato-live-dispatch). Customers can place and track orders, restaurants manage preparation, riders receive offers and admins monitor deliveries.

[Try an order](#try-an-order) · [Role guide](#using-accounts) · [Browser tests](#verification) · [Deployment](#deployment) · [Troubleshooting](#troubleshooting)

## Run locally

Use Node 24 and npm. If you already have a running API, skip to the second step.

### 1. Start the API and worker

For a first local walkthrough, use a disposable backend with both demo flags enabled. Follow the [backend prerequisites](https://github.com/MayankKandpal03/tomato-live-dispatch#quick-start) and run these commands from the parent directory. Skip the clone if you already have the backend.

```bash
git clone https://github.com/MayankKandpal03/tomato-live-dispatch.git Tomato
cd Tomato
uv sync --locked
bash scripts/setup_local.sh
EVAL_ENABLED=true DEMO_ENABLED=true docker compose up -d --build --wait
bash scripts/check_release.sh http://127.0.0.1:8000 --probes-only
```

Expect four HTTP 200 checks. [Swagger UI](http://127.0.0.1:8000/docs) is on the API port. Omit both flags for ordinary accounts. The demo creates test users and signs mock payments, so keep it off on shared or grading hosts.

### 2. Start the browser client

In a second terminal, start in the same parent directory. Skip the first two commands if you are already in this checkout.

```bash
git clone https://github.com/MayankKandpal03/tomato-frontend.git "Tomato Frontend"
cd "Tomato Frontend"
npm ci
npm run dev
```

Open [Tomato Live](http://localhost:5173) or the URL printed by Vite. [Vite](vite.config.ts) proxies `/api`, `/docs` and `/openapi.json` to `http://127.0.0.1:8000`. For a different trusted backend, start Vite with `API_ORIGIN=https://your-api.example npm run dev`. Use the origin alone, without `/api`. Check health and readiness directly on the API port.

## Try an order

Choose **Try a demo delivery**. The app creates three API accounts and keeps the demo rider online while you switch roles. Demo coordinates take the place of device GPS. Stay in the same tab until you finish.

1. **Customer** · Select **New order**, check the sample dish and destination, then choose **Review order** and **Place order**. Select **Pay in demo**. The signed mock payment changes the payment label to **Paid**. The order stays **Placed** until the restaurant accepts.
2. **Restaurant** · Open the order, choose **Accept order**, then **Mark ready**. Dispatch now searches for a rider.
3. **Rider** · Choose **Accept offer** within 30 seconds of dispatch, then **Pick up**.
4. **Customer** · Check for **Live**, the rider marker and the arrival estimate. Ask **Where is my order?** or **Why is it late?** in the support panel.
5. **Rider** · Choose **Mark delivered** and **Go offline**. Switch to **Customer** to review the restaurant and rider, then select **End demo**.

On a phone, select an order row to see its details. Ending the demo or reloading clears the session from browser memory. Test records remain on the backend.

## Using accounts

Choose **Sign in** to use a registered account, or **Use a token** for an evaluation JWT. You can select a visible order or search by its full ID. Each role has its own permissions.

| Role | What you can do |
|---|---|
| Customer | Register with optional home coordinates, activate Plus, browse open restaurants, request a quote, place an order, track it and review a delivery. Before the kitchen accepts, preview the refund and confirm cancellation. |
| Restaurant | Register a pickup location and preparation time. Accept paid orders and mark them ready. Cancel before pickup when allowed. |
| Rider | Set capacity at registration. Use **Go online** to grant GPS access, then accept or decline offers and record pickup and delivery. |
| Admin | Sign in with a privately seeded account. Inspect assignment counts, demand, delay reasons and active orders. Replace a pending offer when necessary. |

The API has no menu catalog. Enter dish names and unit prices in rupees. The client converts them to integer paise. Checkout sends the quoted total and retains one idempotency key for retries on the same confirmation. After a lost connection, retry from that screen. If you reloaded, check the order list before placing another order.

Outside a demo session, the provider must send a [signed payment webhook](https://github.com/MayankKandpal03/tomato-live-dispatch#mock-payment). Never place webhook secrets, JWT signing keys, admin credentials or AI provider keys in the client bundle.

## Rider availability and tracking

- While sharing, the rider view sends a location every five seconds and checks for offers every two seconds. GPS requires HTTPS or localhost. **Go offline** stops sharing and asks the backend to release pending offers. Signing out and leaving the page also attempt sign-off.
- If the browser cannot reach the API, 60 seconds of silence makes a rider ineligible. The worker checks pending offers every second. An accepted delivery stays with its rider. See the [two-rider handoff check](https://github.com/MayankKandpal03/tomato-live-dispatch#verify-rider-handoff).
- Customers and admins use authenticated [server-sent events](https://github.com/MayankKandpal03/tomato-live-dispatch#server-sent-events). A fresh snapshot initializes the map. Status, position and ETA updates arrive over the same connection. The client hides stale rider positions and clears the map when an order ends.
- A temporary stream failure triggers a reconnect after 2.5 seconds. An expired token requires signing in again. The browser sends JWTs in the Authorization header and keeps them in memory.

## Verification

Run the same build and default browser checks as CI from this checkout.

```bash
npm run build
npx playwright install chromium
npm test
```

The build type-checks the project and writes `dist/`. Run `npm run preview` to inspect it, then stop preview before testing. Playwright starts Vite at `http://127.0.0.1:4173` and uses Chromium. The [test suite](tests/checkout.spec.ts) selects cases from the environment.

| Command | Expected coverage |
|---|---|
| `npm test` | Two checks for responsive layout, registration fields, pagination past closed restaurants, quote locking and retry keys. Three backend-dependent tests are skipped. |
| `DEMO_TEST=1 npm test` | Four checks with the disposable demo backend. Adds delivery, tracking, support, reviews, rider sign-off, mobile registration, Plus and cancellation. |
| `DEMO_TEST=1 npm test` with test admin credentials | All five checks, including the admin dashboard. |

For the last check, set `ADMIN_EMAIL` and `ADMIN_PASSWORD` privately in the shell, run `uv run python -m scripts.seed_admin` from the backend directory after startup, then run the test command from this checkout with the same variables. There is no public admin registration. Set `CHROMIUM_PATH` only if you want to supply your own browser executable.

## Deployment

The [combined deployment](https://github.com/MayankKandpal03/tomato-live-dispatch#combined-deployment) expects this checkout beside the backend as `Tomato Frontend`. Alternatively, set `FRONTEND_PATH` to its absolute path in the backend deployment environment. Configure DNS, `SITE_ADDRESS`, permanent certificate storage and public TCP ports 80 and 443.

The [Dockerfile](Dockerfile) builds the client with Node and serves `dist/` through [Caddy](Caddyfile). Caddy sends API requests, SSE, Socket.IO, documentation and health probes to the internal `api:8000` service. `API_ORIGIN` is a Vite development and preview setting. To deploy a changed frontend, rebuild the site from the backend checkout with the same Compose files used to start it.

## Troubleshooting

| Symptom | What to check |
|---|---|
| The demo button is missing | Open [the proxied schema](http://localhost:5173/openapi.json). The app looks for both `/api/eval/actors` and `/api/demo/orders/{id}/pay` on page load. Restart the backend with both flags and reload. |
| The kitchen cannot accept | Check the payment label. In demo mode, complete **Pay in demo** as the customer. For other accounts, verify the provider callback. |
| A rider sees no offer | Check **Online**, a fresh position near the pickup, available capacity and a paid, ready order. The 30-second deadline starts when the backend creates the offer. |
| Map tiles are blank | Tiles require an internet connection. The map shows coordinates when a tile fails. The order status and ETA come directly from the backend. |
| The app loads but API calls fail | Verify [readiness](http://127.0.0.1:8000/ready), check the Vite proxy target and restart Vite after changing `API_ORIGIN`. |

## Design and assets

The interface uses shadcn/ui with Base UI, Motion for React and GSAP ScrollTrigger. Reduced-motion preferences disable the moving delivery strip and scroll animations. The original Tomato mark is retained. Satoshi comes from [Fontshare](https://www.fontshare.com/fonts/satoshi), with bundled Geist fallback. [OpenStreetMap](https://www.openstreetmap.org/copyright) supplies map tiles and attribution. The app bundles photographs from Unsplash for the [cover](https://images.unsplash.com/photo-1600028068383-ea11a7a101f3), [kitchen](https://images.unsplash.com/photo-1556911220-bff31c812dba), [table](https://images.unsplash.com/photo-1504674900247-0877df9cc836), [pizza](https://images.unsplash.com/photo-1574071318508-1cdbab80d002), [rider](https://images.unsplash.com/photo-1526367790999-0150786686a2) and [dining room](https://images.unsplash.com/photo-1517248135467-4c7edcad34c4).
