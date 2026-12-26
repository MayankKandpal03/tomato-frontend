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
  const shop = { id: "original", name: "Original Kitchen", is_open: true, avg_prep_minutes: 15 }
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
        return route.fulfill({ json: { id: "test", role: "customer", name: "Customer" } })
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
  await page.getByLabel("Dish name").fill("Roll")
  await page.getByLabel("Price in ₹").fill("180")
  await button(page, "Review order").click()
  await expect(page.getByLabel("Dish name")).toBeDisabled()
  await expect(button(page, "Add a dish")).toBeDisabled()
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
  test.skip(!process.env.DEMO_TEST, "Requires a disposable API with both demo flags.")
  const errors: string[] = []
  page.on("pageerror", (e) => errors.push(e.message))
  page.on("console", (message) => {
    if (/Invalid scope|GSAP target .*not found/.test(message.text())) errors.push(message.text())
  })
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await button(page, "Try a demo delivery").click()
  await button(page, "New order").click()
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
  await shot(page, "trip")
  await page.getByText("Rider", { exact: true }).first().click()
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
  await page.getByLabel("Email", { exact: true }).fill("browser-" + Date.now() + "@example.com")
  await page.getByLabel("Password", { exact: true }).fill(crypto.randomUUID())
  await page.getByRole("dialog").getByRole("button", { name: "Create account" }).click()
  await button(page, "Activate Plus").click()
  await expect(page.getByText(/Base fee waived until/)).toBeVisible()
  await button(page, "Sign out").click()
  await button(page, "Try a demo delivery").click()
  await button(page, "New order").click()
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
