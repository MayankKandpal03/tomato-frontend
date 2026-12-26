import { test, expect, type Page } from "@playwright/test"

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true })
const shot = async (page: Page, name: string) => {
  if (process.env.SCREENSHOTS)
    await page.screenshot({ path: process.env.SCREENSHOTS + "/" + name + ".png", fullPage: true })
}
test("homepage, role selection and small screens", async ({ page }) => {
  await page.route("**/openapi.json", (route) => route.fulfill({ json: { paths: {} } }))
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await expect(page.getByText("Try a demo delivery")).toHaveCount(0)
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 840 })
    const fits = await page
      .locator("h1")
      .evaluate(
        (h) =>
          h.scrollWidth <= h.clientWidth + 2 &&
          h.clientHeight / parseFloat(getComputedStyle(h).lineHeight) < 3.1,
      )
    expect(fits, "Heading fits at " + width).toBeTruthy()
  }
  await button(page, "Next question").click()
  await expect(page.getByRole("heading", { name: "Why is it late?" })).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  await button(page, "Start an order").first().click()
  await page.getByText("Restaurant", { exact: true }).click()
  await expect(page.getByLabel("Latitude")).toBeVisible()
  await page.getByText("Rider", { exact: true }).click()
  await expect(page.getByLabel("Orders per trip")).toBeVisible()
  await shot(page, "register")
  await page.keyboard.press("Escape")
  await expect(page.getByRole("dialog")).not.toBeVisible()
})

test("closed pages, selection, delayed quote and idempotent retry", async ({ page }) => {
  const shop = {
    id: "original",
    name: "Original Kitchen",
    is_open: true,
    avg_prep_minutes: 15,
    distance_m: 700,
  }
  const quote = {
    subtotal: 18000,
    total: 21000,
    distance_m: 700,
    delivery_fee: 3000,
    waived_amount: 0,
    plan: "STANDARD",
  }
  const keys: string[] = []
  let release: () => void = () => {}
  const gate = new Promise<void>((r) => {
    release = r
  })
  await page.route("**/openapi.json", (route) => route.fulfill({ json: { paths: {} } }))
  await page.route("**/api/**", async (route) => {
    const req = route.request()
    const path = new URL(req.url())
    switch (path.pathname) {
      case "/api/auth/me":
        return route.fulfill({
          json: {
            id: "test",
            role: "customer",
            name: "Customer",
            address: "14 Market Road",
            home: { lat: 28.631, lng: 77.211 },
          },
        })
      case "/api/restaurants": {
        const offset = Number(path.searchParams.get("offset"))
        const closed = Array.from({ length: 100 }, (_, i) => ({
          ...shop,
          id: "closed" + i,
          is_open: false,
        }))
        return route.fulfill({
          json:
            offset === 0
              ? closed
              : offset === 100
                ? [shop, ...closed.slice(1)]
                : [{ ...shop, id: "last", name: "Another" }],
        })
      }
      case "/api/restaurants/original":
        return route.fulfill({ json: shop })
      case "/api/restaurants/original/menu":
        return route.fulfill({
          json: [
            {
              id: "dish",
              name: "Roll",
              price: 18000,
              remaining: 1,
              orderable: true,
              portion_size: 250,
              unit: "g",
            },
          ],
        })
      case "/api/orders/quote":
        await gate
        return route.fulfill({ json: quote })
      case "/api/orders":
        if (req.method() === "POST") {
          keys.push(req.headers()["idempotency-key"])
          expect(req.postDataJSON()).toMatchObject({
            restaurant_id: shop.id,
            expected_total: 21000,
            items: [{ name: "Roll", quantity: 1, price: 18000 }],
          })
          return route.abort("failed")
        }
        return route.fulfill({ json: { items: [], next_cursor: null } })
      case "/api/memberships/me":
        return route.fulfill({ json: { plan: "STANDARD", base_fee: 3000 } })
      default:
        return route.fulfill({ json: { count: 0 } })
    }
  })
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await button(page, "Sign in").click()
  await button(page, "Use a token").click()
  await page.getByLabel("Access token").fill("test")
  await page.getByRole("dialog").getByRole("button", { name: "Use a token" }).click()
  await button(page, "New order").click()
  await button(page, "More restaurants").click()
  await expect(page.getByText(/Original Kitchen/).first()).toBeVisible()
  await button(page, "More restaurants").click()
  await expect(button(page, "More restaurants")).toHaveCount(0)
  await button(page, "Previous restaurants").click()
  await page.getByRole("button", { name: /Original Kitchen/ }).click()
  await button(page, "Add Roll").click()
  await expect(button(page, "Add another Roll")).toBeDisabled()
  await button(page, "Review order").click()
  await expect(button(page, "Remove Roll")).toBeDisabled()
  await expect(page.getByLabel("Special instructions")).toBeDisabled()
  release()
  await expect(page.getByText("1 × Roll")).toBeVisible()
  const place = page.getByRole("button", { name: /Place order/ })
  await place.click()
  await expect(page.getByRole("alert")).toBeVisible()
  await place.click()
  await expect.poll(() => keys.length).toBe(2)
  expect(keys[0]).toBeTruthy()
  expect(keys[0]).toBe(keys[1])
})

test("paid delivery, live tracking, rider availability, support and reviews", async ({ page }) => {
  test.skip(!process.env.DEMO_TEST, "Requires a disposable API with demo access.")
  const errors: string[] = []
  page.on("pageerror", (e) => errors.push(e.message))
  page.on("console", (message) => {
    if (/Invalid scope|GSAP target .*not found/.test(message.text())) errors.push(message.text())
  })
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await button(page, "Try a demo delivery").click()
  await button(page, "New order").click()
  await button(page, "Add Paneer roll").click()
  await shot(page, "menu")
  await button(page, "Review order").click()
  await page.getByRole("button", { name: /Place order/ }).click()
  await button(page, "Pay in demo").click()
  await expect(page.getByText("Paid", { exact: true })).toBeVisible()
  await expect(page.getByText("Live", { exact: true }).last()).toBeVisible()
  await button(page, "Where is my order?").click()
  await expect(page.locator(".support [aria-live]")).toContainText("PLACED")
  await shot(page, "tracking")
  await page.getByText("Restaurant", { exact: true }).first().click()
  await button(page, "Accept order").click()
  await button(page, "Mark ready").click()
  await expect(page.getByText("Finding a nearby rider.")).toBeVisible()
  await page.getByText("Rider", { exact: true }).first().click()
  await expect(button(page, "Accept offer")).toBeVisible()
  await shot(page, "offer")
  await button(page, "Accept offer").click()
  await button(page, "Pick up").click()
  await expect(button(page, "Mark delivered")).toBeVisible()
  await page.getByText("Customer", { exact: true }).first().click()
  await expect(page.locator(".legend")).toContainText("Rider")
  const code = page.getByLabel("Delivery OTP")
  await expect(code).toHaveText(/^\d{6}$/)
  const pin = await code.innerText()
  await shot(page, "trip")
  await page.getByText("Rider", { exact: true }).first().click()
  await expect(button(page, "Mark delivered")).toBeDisabled()
  await page.getByLabel("Delivery OTP").fill(pin)
  await button(page, "Mark delivered").click()
  await expect(page.getByText("Delivery reviews")).toBeVisible()
  await button(page, "Go offline").click()
  await expect(button(page, "Go online")).toBeVisible()
  await page.getByText("Customer", { exact: true }).first().click()
  await button(page, "Review restaurant").click()
  await button(page, "Review rider").click()
  await expect(page.getByText("Rider · 5 / 5")).toBeVisible()
  await expect(page.locator(".leaflet-container")).toHaveCount(0)
  await button(page, "End demo").click()
  await expect(page.locator(".hero-photo img")).toBeVisible()
  expect(errors).toEqual([])
})

test("customer registration, Plus and cancellation on a phone", async ({ page }) => {
  test.skip(!process.env.DEMO_TEST, "Requires a disposable API with demo access.")
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await button(page, "Start an order").first().click()
  await page.getByLabel("Name", { exact: true }).fill("Browser customer")
  await page.getByLabel("Phone number").fill("9876543210")
  await page.getByLabel("Age", { exact: true }).fill("24")
  await page.getByLabel("Complete address").fill("14 Market Road, New Delhi")
  await page.context().grantPermissions(["geolocation"])
  await page.context().setGeolocation({ latitude: 28.632, longitude: 77.21 })
  await button(page, "Use my location").click()
  await expect(page.getByLabel("Latitude")).toHaveValue("28.632000")
  await page.getByLabel("Email", { exact: true }).fill("browser-" + Date.now() + "@example.com")
  await page.getByLabel("Password", { exact: true }).fill(crypto.randomUUID())
  await page.getByRole("dialog").getByRole("button", { name: "Create account" }).click()
  await button(page, "Edit address").click()
  await page.getByLabel("Complete address").fill("18 Market Road, New Delhi")
  await button(page, "Save address").click()
  await expect(page.getByText("18 Market Road, New Delhi")).toBeVisible()
  await page.getByRole("button", { name: /Buy Plus/ }).click()
  await expect(page.getByText(/Base fee waived until/)).toBeVisible()
  await button(page, "Sign out").click()
  await button(page, "Try a demo delivery").click()
  await button(page, "New order").click()
  await button(page, "Add Paneer roll").click()
  await shot(page, "menu")
  await button(page, "Review order").click()
  await page.getByRole("button", { name: /Place order/ }).click()
  await expect(button(page, "Pay in demo")).toBeVisible()
  await button(page, "Cancel order").click()
  await button(page, "Confirm cancellation").click()
  await expect(page.getByText("Cancelled.", { exact: true })).toBeVisible()
  await expect(page.locator(".leaflet-container")).toHaveCount(0)
  expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(360)
  await button(page, "End demo").click()
})

test("admin login and dispatch counters", async ({ page }) => {
  test.skip(
    !process.env.DEMO_TEST || !process.env.ADMIN_PASSWORD || !process.env.ADMIN_EMAIL,
    "Requires a seeded test administrator.",
  )
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await button(page, "Sign in").click()
  await page.getByLabel("Email", { exact: true }).fill(process.env.ADMIN_EMAIL!)
  await page.getByLabel("Password", { exact: true }).fill(process.env.ADMIN_PASSWORD!)
  await page.getByRole("dialog").getByRole("button", { name: "Sign in" }).click()
  await expect(page.getByText("Dispatch checks")).toBeVisible()
  await expect(page.getByText("Violations")).toBeVisible()
  await expect(page.getByText("Delay reasons")).toBeVisible()
  await expect(page.getByText("Rider demand")).toBeVisible()
  await shot(page, "admin")
})

async function startProfile(page: Page, role: "Restaurant" | "Rider") {
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await button(page, "Start an order").first().click()
  await page.getByText(role, { exact: true }).click()
  await page
    .getByLabel("Email", { exact: true })
    .fill("profile-" + crypto.randomUUID() + "@example.com")
  await page.getByLabel("Password", { exact: true }).fill(crypto.randomUUID())
  await page.getByLabel("Phone number").fill("9876543210")
}

test("restaurant address lookup, five-dish launch and editing stock", async ({ page }) => {
  test.skip(!process.env.DEMO_TEST, "Creates a kitchen in the disposable backend.")
  await page.route("https://photon.komoot.io/api/**", (route) =>
    route.fulfill({
      json: {
        features: [
          {
            geometry: { coordinates: [77.21, 28.632] },
            properties: { name: "Market Road", city: "New Delhi" },
          },
        ],
      },
    }),
  )
  await startProfile(page, "Restaurant")
  await page.getByLabel("Restaurant name").fill("Market Kitchen")
  await page.getByLabel("Owner’s name").fill("Test owner")
  await page.getByLabel("Complete address").fill("14 Market Road, New Delhi")
  await button(page, "Find address").click()
  await button(page, "Market Road, New Delhi").click()
  await expect(page.getByLabel("Longitude")).toHaveValue("77.210000")
  await page.getByLabel("Restaurant description").fill("Local vegetarian food")
  await page.getByLabel("Cuisine").fill("Indian")
  await page.getByLabel("Opens at").fill("08:00")
  await page.getByLabel("Closes at").fill("18:00")
  await page.getByRole("dialog").getByRole("button", { name: "Create account" }).click()
  for (let i = 0; i < 5; i++) {
    await expect(page.getByText(i + " of 5 dishes", { exact: false })).toBeVisible()
    await button(page, "Add dish").click()
    await page.getByLabel("Dish name").fill("Thali " + i)
    await page.getByLabel("Description", { exact: true }).fill("Rice, dal and bread")
    await page.getByLabel("Daily portions").fill("10")
    await page.getByLabel("Price in ₹").fill("145")
    await page.getByLabel("Portion size").fill("450")
    await button(page, "Save dish").click()
  }
  await expect(page.getByText("Taking orders all day")).toBeVisible()
  await page.getByText("Manage menu · 5 dishes").click()
  await button(page, "Edit Thali 1").click()
  await page.getByLabel("Daily portions").fill("0")
  await button(page, "Save changes").click()
  await expect(page.getByText(/0 of 0 left · Sold out/)).toBeVisible()
})

test("rider registers with load limit, shares GPS and signs off", async ({ page }) => {
  test.skip(!process.env.DEMO_TEST, "Creates a rider in the disposable backend.")
  await page.context().grantPermissions(["geolocation"])
  await page.context().setGeolocation({ latitude: 28.63, longitude: 77.21 })
  await startProfile(page, "Rider")
  await page.getByLabel("Name", { exact: true }).fill("Browser rider")
  await page.getByLabel("Age", { exact: true }).fill("25")
  await page.getByLabel("Vehicle details").fill("Bicycle")
  await page.getByLabel("Max load (kg)").fill("4")
  await page.getByRole("dialog").getByRole("button", { name: "Create account" }).click()
  await expect(page.getByText(/0 \/ 4000 g in use/)).toBeVisible()
  await button(page, "Go online").click()
  await expect(page.getByText("Waiting for nearby offers.")).toBeVisible()
  await button(page, "Go offline").click()
  await expect(button(page, "Go online")).toBeVisible()
})
