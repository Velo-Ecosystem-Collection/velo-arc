import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem("ui-redesign-fixture-loaded")) return;
    localStorage.clear();
    localStorage.setItem("theme", "dark");
    localStorage.setItem("ai_panel_open", "false");
    localStorage.setItem("velo-arc-state", JSON.stringify({
      _version: "1.0",
      workspace: {
        treeData: [{
          id: "contract",
          name: "contract",
          type: "folder",
          children: [{ id: "contract/Cargo.toml", name: "Cargo.toml", type: "file", children: [] }],
        }],
        fileContents: { "contract/Cargo.toml": '[package]\nname = "browser-test-contract"\nversion = "0.1.0"\nedition = "2021"\n' },
        expandedFolders: ["contract"],
      },
      sidebar: { width: 400, isCollapsed: false, activePanel: "explorer" },
    }));
    sessionStorage.setItem("ui-redesign-fixture-loaded", "true");
  });
  await page.goto("/");
  await expect(page.getByRole("navigation", { name: "IDE panels" })).toBeVisible();
});

test("the mobile guard centers its wordmark and hides the workspace below desktop width", async ({ page }) => {
  const guard = page.getByRole("main", { name: "Open on desktop" });
  const workspace = page.getByRole("navigation", { name: "IDE panels" });

  for (const width of [320, 768]) {
    await page.setViewportSize({ width, height: 220 });
    await expect(guard).toBeVisible();
    await expect(workspace).toBeHidden();
    const logo = guard.getByRole("img", { name: "Velo Arc" });
    await expect(logo).toBeVisible();
    const bounds = await logo.boundingBox();
    expect(Math.abs(bounds.x + bounds.width / 2 - width / 2)).toBeLessThan(1);
    await expect(guard.getByText(/Use a desktop or laptop/)).toBeInViewport();
  }

  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(guard).toBeHidden();
  await expect(workspace).toBeVisible();
});

test("sidebar navigation, keyboard collapse, settings, and theme persist", async ({ page }) => {
  const panelNav = page.getByRole("navigation", { name: "IDE panels" });
  const explorer = panelNav.getByRole("button", { name: "Explorer", exact: true });
  const deploy = panelNav.getByRole("button", { name: "Deploy", exact: true });
  const sidebarPanel = page.locator(".sidebar-panel");

  await deploy.click();
  await expect(deploy).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("Build Contract", { exact: true })).toBeVisible();

  await page.keyboard.press("Control+B");
  await expect(sidebarPanel).toHaveClass(/hidden/);
  await explorer.click();
  await expect(sidebarPanel).not.toHaveClass(/hidden/);

  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("tab", { name: "Appearance" }).click();
  await page.getByRole("button", { name: "Modern Light" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

  await page.getByRole("button", { name: "Close settings" }).click();
  await expect.poll(async () => page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem("velo-arc-state"));
    return Date.now() - state._lastUpdated;
  })).toBeGreaterThan(60);
  await deploy.click();
  await expect(deploy).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("velo-arc-state")).sidebar.activePanel)).toBe("deploy");
  await page.reload();
  await expect(page.getByRole("navigation", { name: "IDE panels" }).getByRole("button", { name: "Deploy", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});

test("contract action buttons share a filled design in both Arc themes", async ({ page }) => {
  await page.getByRole("navigation", { name: "IDE panels" })
    .getByRole("button", { name: "Deploy", exact: true }).click();
  await page.getByRole("button", { name: "Compile", exact: true }).click();
  await page.getByRole("button", { name: "Deploy Contract", exact: true }).click();
  const build = page.getByRole("button", { name: "Build Contract", exact: true });
  const deploy = page.locator(".deploy-panel").getByRole("button", { name: "Deploy", exact: true });

  await expect(build).toBeEnabled();
  await expect(deploy).toBeDisabled();
  await expect(deploy).toHaveCSS("opacity", "0.8");
  for (const button of [build, deploy]) {
    await expect(button).toHaveCSS("background-color", "rgb(255, 255, 255)");
    await expect(button).toHaveCSS("color", "rgb(0, 0, 0)");
  }

  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("tab", { name: "Appearance" }).click();
  await page.getByRole("button", { name: "Modern Light" }).click();
  await page.getByRole("button", { name: "Close settings" }).click();

  for (const button of [build, deploy]) {
    await expect(button).toHaveCSS("background-color", "rgb(39, 39, 42)");
    await expect(button).toHaveCSS("color", "rgb(255, 255, 255)");
  }
});

test("Sonner reports a GitHub clone error", async ({ page }) => {
  await page.getByRole("button", { name: "Create Project" }).click();
  await page.getByText("Clone from GitHub", { exact: true }).click();
  await page.getByRole("textbox", { name: "GitHub repository URL" }).fill("not-a-github-url");
  await page.getByRole("button", { name: "Clone", exact: true }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Confirm" }).click();

  const notifications = page.getByRole("region", { name: "Notifications alt+T" });
  await expect(notifications.getByText("Invalid GitHub URL. Please use format: https://github.com/owner/repo", { exact: true })).toBeVisible();
});

for (const savedPanel of ["fullstack", "preview"]) {
  test(`Explorer opens when the saved sidebar panel is ${savedPanel}`, async ({ page }) => {
    await page.evaluate((panel) => {
      const state = JSON.parse(localStorage.getItem("velo-arc-state"));
      state.sidebar.activePanel = panel;
      localStorage.setItem("velo-arc-state", JSON.stringify(state));
    }, savedPanel);
    await page.reload();

    const explorer = page.getByRole("navigation", { name: "IDE panels" })
      .getByRole("button", { name: "Explorer", exact: true });
    await expect(explorer).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByText("Cargo.toml", { exact: true })).toBeVisible();
  });
}

test("Fullstack and Preview are unavailable from Arc's navigation", async ({ page }) => {
  const vercelSessionRequests = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname.endsWith("/vercel/oauth/me")) {
      vercelSessionRequests.push(request);
    }
  });
  await page.reload();

  const panelNav = page.getByRole("navigation", { name: "IDE panels" });
  const deploy = panelNav.getByRole("button", { name: "Deploy", exact: true });
  await deploy.click();
  await expect(panelNav.getByRole("button", { name: "Fullstack", exact: true })).toHaveCount(0);
  await expect(panelNav.getByRole("button", { name: "Preview Frontend", exact: true })).toHaveCount(0);

  await page.evaluate(() => {
    for (const panel of ["fullstack", "preview"]) {
      window.dispatchEvent(new CustomEvent("soroban:setSidebarPanel", { detail: { panel } }));
    }
    window.dispatchEvent(new CustomEvent("soroban:runInIde"));
  });
  await expect(deploy).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("Build Contract", { exact: true })).toBeVisible();

  await page.keyboard.press("Control+Shift+P");
  const palette = page.getByRole("dialog", { name: "Command Palette" });
  await expect(palette.getByRole("button", { name: /Show Explorer/ })).toBeVisible();
  await expect(palette.getByRole("button", { name: /Open (Fullstack|Preview)/ })).toHaveCount(0);
  expect(vercelSessionRequests).toHaveLength(0);
});

test("the Deploy wallet selector connects Noir on Testnet", async ({ page }) => {
  const address = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";
  await page.evaluate((address) => {
    window.noir = {
      stellar: {
        isNoir: true,
        requestAccess: async () => ({ address }),
        getNetwork: async () => ({
          networkPassphrase: sessionStorage.getItem("noir-testnet")
            ? "Test SDF Network ; September 2015"
            : "Public Global Stellar Network ; September 2015",
        }),
      },
    };
  }, address);
  await page.route("https://horizon-testnet.stellar.org/accounts/**", (route) =>
    route.fulfill({ json: { balances: [] } }),
  );

  await page.getByRole("navigation", { name: "IDE panels" })
    .getByRole("button", { name: "Deploy", exact: true }).click();
  await page.getByRole("button", { name: "Wallet", exact: true }).click();
  const selector = page.getByRole("combobox", { name: "External wallet" });
  await selector.selectOption({ label: "Noir" });
  const connect = page.getByRole("button", { name: "Connect Noir", exact: true });
  await connect.click();
  await expect(page.getByText("Switch Noir to Testnet, then reconnect.")).toBeVisible();

  await page.evaluate(() => sessionStorage.setItem("noir-testnet", "1"));
  await connect.click();
  await expect(selector).toBeDisabled();
  await expect(page.getByRole("button", { name: "Disconnect" })).toBeVisible();
});
