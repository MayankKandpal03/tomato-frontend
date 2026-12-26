# Tomato Live

[![Frontend](https://github.com/MayankKandpal03/tomato-frontend/actions/workflows/ci.yml/badge.svg)](https://github.com/MayankKandpal03/tomato-frontend/actions/workflows/ci.yml)

A responsive React and TypeScript client for [Tomato Live Dispatch](https://github.com/MayankKandpal03/tomato-live-dispatch). The API owns prices, payment state, status changes, assignments, arrival estimates and support answers.

## Run locally

Use Node 24 and npm. Start the [backend and worker](https://github.com/MayankKandpal03/tomato-live-dispatch#quick-start) first. The default API origin is http://127.0.0.1:8000.

```bash
npm ci
npm run dev
```

Open [Tomato Live](http://localhost:5173). Set `API_ORIGIN` before starting Vite to use another trusted API. Requests go through the same-origin proxy. The browser holds access tokens in memory. Reloading signs you out. Never put administrator passwords, JWT signing keys, payment secrets or inference credentials in frontend configuration.

## Try an order

For a disposable local demo, run this from the **backend** checkout after the local setup.

```bash
EVAL_ENABLED=true DEMO_ENABLED=true docker compose up -d --build --wait
```

1. Open the frontend and select **Try a demo delivery**. This action appears only when both demo endpoints are present. The three roles use API-issued tokens. Demo coordinates replace device GPS.
2. Choose **New order**, check the sample dish and destination, review the quote, place the order and select **Pay in demo**. The API signs a mock payment. No real money moves.
3. Switch to **Restaurant**, open the order, accept it and mark it ready.
4. Switch to **Rider**. Accept the offer within 30 seconds and choose **Pick up**. The customer view shows live progress and the rider position.
5. Mark the delivery complete as the rider. Back in **Customer**, review the kitchen and the rider. On a phone, tap a row to open an order.

Keep demo payments disabled on a grading host. Outside demo mode the payment provider must send the signed webhook directly to the backend.

## Using accounts

- **Customers** can register with optional home coordinates, activate demo Plus, browse open restaurants, enter menu items and prices in rupees, set a drop point and check a quote. The API expects item prices in paise and has no menu catalog. A confirmation reuses the same basket and idempotency key on retry. Cancellation shows the applicable refund before submission.
- **Restaurants** register a pickup location and preparation time. The kitchen queue shows payment and preparation progress.
- **Riders** choose when to share GPS. The browser sends a heartbeat every five seconds. Going offline or signing out ends location sharing and requests sign-off. The worker releases pending offers when heartbeat or position freshness expires. Assigned work stays with the rider. GPS requires a secure context or localhost.
- **Admins** sign in using a privately seeded account to inspect assignment counters, surge zones, delays and pending offers. There is no public admin registration.

Use **Sign in → Use a token** for an evaluation account. Search for an order by its full ID or choose it from the order list. Customer and admin tracking uses authenticated SSE at `GET /api/orders/{id}/track`. Snapshots, status and location frames update the map and ETA. Interrupted streams reconnect, and terminal orders clear the live map. The support panel accepts both status and delay questions.

## Verification

```bash
npm run build
npx playwright install chromium
npm test
# With a disposable backend running and both demo flags enabled
DEMO_TEST=1 npm test
```

The default suite checks responsive layout, registration fields, restaurant pagination past closed pages, quote locking and the checkout retry key. Demo mode adds a complete delivery, tracking, support, reviews, sign-off, registration, Plus and mobile cancellation. Supply `ADMIN_EMAIL` and `ADMIN_PASSWORD` in the test process only to include the admin check. The test server uses port 4173.

## Deployment

The [site overlay](https://github.com/MayankKandpal03/tomato-live-dispatch#combined-deployment) builds this Dockerfile, serves the Vite output through Caddy and routes API requests, Swagger, SSE and Socket.IO to the backend. Keep the checkout beside the backend as `Tomato Frontend` or set `FRONTEND_PATH` to this directory. The host needs DNS, persistent certificate storage and public ports 80 and 443.

## Design and assets

The interface uses shadcn/ui with Base UI, Motion for React and GSAP ScrollTrigger. Reduced-motion preferences disable the moving delivery strip and scroll animations. The original Tomato mark is retained. Satoshi comes from [Fontshare](https://www.fontshare.com/fonts/satoshi), with bundled Geist fallback. [OpenStreetMap](https://www.openstreetmap.org/copyright) supplies map tiles and attribution. The app bundles photographs from Unsplash for the [cover](https://images.unsplash.com/photo-1600028068383-ea11a7a101f3), [kitchen](https://images.unsplash.com/photo-1556911220-bff31c812dba), [table](https://images.unsplash.com/photo-1504674900247-0877df9cc836), [pizza](https://images.unsplash.com/photo-1574071318508-1cdbab80d002), [rider](https://images.unsplash.com/photo-1526367790999-0150786686a2) and [dining room](https://images.unsplash.com/photo-1517248135467-4c7edcad34c4).
