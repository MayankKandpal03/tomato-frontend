# Tomato Live

[![Frontend](https://github.com/MayankKandpal03/tomato-frontend/actions/workflows/ci.yml/badge.svg)](https://github.com/MayankKandpal03/tomato-frontend/actions/workflows/ci.yml)

Tomato Live is the React and TypeScript client for [Tomato Live Dispatch](https://github.com/MayankKandpal03/tomato-live-dispatch). Customers can place and track orders, restaurants manage preparation, riders receive offers and admins monitor deliveries.

[Try an order](#try-an-order) · [Role guide](#using-accounts) · [Browser tests](#verification) · [Deployment](#deployment) · [Troubleshooting](#troubleshooting)

## Run locally

Use Node 24 and npm. If you already have a running API, skip to the second step.

### 1. Start the API and worker

For a first local walkthrough, use a disposable backend with demo sessions enabled. Follow the [backend prerequisites](https://github.com/MayankKandpal03/tomato-live-dispatch#quick-start) and run these commands from the parent directory. Skip the clone if you already have the backend.

```bash
git clone https://github.com/MayankKandpal03/tomato-live-dispatch.git Tomato
cd Tomato
uv sync --locked
bash scripts/setup_local.sh
DEMO_ENABLED=true docker compose up -d --build --wait
bash scripts/check_release.sh http://127.0.0.1:8000 --probes-only
```

Expect four HTTP 200 checks. [Swagger UI](http://127.0.0.1:8000/docs) is on the API port. Set `DEMO_ENABLED=false` to hide practice sessions and mock payments. The demo creates test users and signs mock payments, so keep it off on shared or grading hosts.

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

1. **Customer** · Choose **New order**, add a Paneer roll, review the quote, place the order and choose **Pay in demo**. Payment starts rider search. The stage stays **Placed** until the kitchen accepts.
2. **Restaurant** · Open the order, choose **Accept order**, then **Mark ready**.
3. **Rider** · Check pickup, destination, distance, weight and the deadline. Accept the offer within 30 seconds. Choose **Pick up** when the kitchen is ready. If the deadline passes, the worker retries after checking other eligible riders.
4. **Customer** · Watch the marker, remaining distance and ETA. Ask **Where is my order?** or **Why is it late?**. After pickup, a six-digit code appears once the rider is within 1 km. Share it at handoff.
5. **Rider** · Enter the customer's **Delivery OTP**, choose **Mark delivered**, then **Go offline**. The customer can now review both parties. Select **End demo** to finish.

On a phone, select an order row to see its details. Ending the demo or reloading clears the session from browser memory. Test records remain on the backend.

## Using accounts

Choose **Sign in** to use a registered account, or **Use a token** for an evaluation JWT. You can select a visible order or search by its full ID. Each role has its own permissions.

| Role | What you can do |
|---|---|
| Customer | Register with a name, phone, age, full address and map position. Use **Edit address** for future orders. Browse kitchens within 18 km, buy Plus, review a cart, pay, track and rate your order. Cancel before the kitchen accepts. |
| Restaurant | Register the restaurant, owner, phone, address, pickup pin, description, cuisine and hours. Add five distinct dishes to go live. Edit portions, stock, price or availability. Accept paid orders around the clock and mark them ready. |
| Rider | Supply a phone, age, vehicle, weight limit in kg and up to two orders per trip. **Go online** requests GPS permission. Check reserved and active capacity, accept or decline offers, pick up and verify delivery. |
| Admin | Sign in with a privately seeded account. Inspect assignment counts, demand, delay reasons and active orders. Replace a pending offer when necessary. |

### Addresses, stock and checkout

**Find address** sends the address you enter to [Photon](https://photon.komoot.io/). Choose a result and verify the map pin. **Use my location** asks the browser for access. You can also type coordinates and adjust the pin by tapping the map. Existing orders keep their original destination if the address changes.

Use separate browser profiles to try registered accounts. Create a kitchen near the customer's saved pin. For each dish enter a description, daily portion count, size, unit and price in rupees. Pieces also need grams per piece. Enter the rider's carrying limit in kg. The API stores prices as integer paise and load as grams. Remaining portions exclude both payments in progress and completed sales. Stock renews at midnight in India.

Plus costs ₹99 for 30 days in the mock flow. It waives the ₹30 base fee through 5 km. Both plans add ₹10 for each started kilometre above 5 km. Distance uses a straight line. The API rechecks the basket, price, distance and available portions when the customer confirms. The client reuses the same idempotency key for retries from the confirmation screen. Check order history before starting another checkout after reloading.

A pending payment holds stock for 15 minutes. With the demo flag enabled, the customer can trigger a signed mock payment. With it disabled, the provider must send a [signed payment webhook](https://github.com/MayankKandpal03/tomato-live-dispatch#mock-payment). Keep signing keys, database URLs, admin passwords and AI credentials on the server.

### Reading the frontend

Start at [main.tsx](src/main.tsx) and [api.ts](src/api.ts). Follow [registration](src/Auth.tsx) and [address selection](src/Address.tsx) into [the role workspace](src/Board.tsx). Compare [kitchen inventory](src/Kitchen.tsx) with [customer checkout](src/Checkout.tsx). Follow [rider presence](src/Rider.tsx), [tracking](src/Tracking.tsx) and [order actions](src/OrderDetail.tsx) through pickup, OTP and reviews. See the [backend reading guide](https://github.com/MayankKandpal03/tomato-live-dispatch#reading-guide) for each API handler and worker.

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
| `npm test` | Two checks for responsive layout, registration fields, pagination past closed restaurants, quote locking and retry keys. Five backend-dependent tests are skipped. |
| `DEMO_TEST=1 npm test` | Six checks with the disposable demo backend. Adds address lookup with a simulated Photon response, phone registration, kitchen launch, stock edits, rider GPS, delivery OTP, live tracking, support, reviews, Plus and cancellation. |
| `DEMO_TEST=1 npm test` with test admin credentials | All seven checks, including the admin dashboard. |

For the last check, set `ADMIN_EMAIL` and `ADMIN_PASSWORD` privately in the shell, run `uv run python -m scripts.seed_admin` from the backend directory after startup, then run the test command from this checkout with the same variables. There is no public admin registration. Set `CHROMIUM_PATH` only if you want to supply your own browser executable.

## Deployment

For Neon, follow the backend’s [production instructions](https://github.com/MayankKandpal03/tomato-live-dispatch#production-with-neon). The frontend uses same-origin requests and needs no private environment file.

The [combined deployment](https://github.com/MayankKandpal03/tomato-live-dispatch#combined-deployment) expects this checkout beside the backend as `Tomato Frontend`. Alternatively, set `FRONTEND_PATH` to its absolute path in the backend deployment environment. Configure DNS, `SITE_ADDRESS`, permanent certificate storage and public TCP ports 80 and 443.

The [Dockerfile](Dockerfile) builds the client with Node and serves `dist/` through [Caddy](Caddyfile). Caddy sends API requests, SSE, Socket.IO, documentation and health probes to the internal `api:8000` service. `API_ORIGIN` is a Vite development and preview setting. To deploy a changed frontend, rebuild the site from the backend checkout with the same Compose files used to start it.

## Troubleshooting

| Symptom | What to check |
|---|---|
| The demo button is missing | Open [the proxied schema](http://localhost:5173/openapi.json). The app looks for both `/api/demo/session` and `/api/demo/orders/{id}/pay` on page load. Restart the backend with `DEMO_ENABLED=true` and reload. |
| The kitchen cannot accept | Check the payment label. In demo mode, complete **Pay in demo** as the customer. For other accounts, verify the provider callback. |
| A rider sees no offer | Check **Online**, a fresh position near the pickup, slot and weight limits and a paid order. Evaluation orders must also be ready. The 30-second deadline starts when the backend creates the offer. |
| Map tiles are blank | Tiles require an internet connection. The map shows coordinates when a tile fails. The order status and ETA come directly from the backend. |
| The app loads but API calls fail | Verify [readiness](http://127.0.0.1:8000/ready), check the Vite proxy target and restart Vite after changing `API_ORIGIN`. |

## Design and assets

The interface uses shadcn/ui with Base UI, Motion for React and GSAP ScrollTrigger. Reduced-motion preferences disable the moving delivery strip and scroll animations. The original Tomato mark is retained. Satoshi comes from [Fontshare](https://www.fontshare.com/fonts/satoshi), with bundled Geist fallback. [OpenStreetMap](https://www.openstreetmap.org/copyright) supplies map tiles and attribution. The app bundles photographs from Unsplash for the [cover](https://images.unsplash.com/photo-1600028068383-ea11a7a101f3), [kitchen](https://images.unsplash.com/photo-1556911220-bff31c812dba), [table](https://images.unsplash.com/photo-1504674900247-0877df9cc836), [pizza](https://images.unsplash.com/photo-1574071318508-1cdbab80d002), [rider](https://images.unsplash.com/photo-1526367790999-0150786686a2) and [dining room](https://images.unsplash.com/photo-1517248135467-4c7edcad34c4).
