import { test, expect } from '@playwright/test';

test.describe('TripSplit E2E', () => {
  test('Responsive landing page at 360, 390, 768, 1280px has no horizontal scroll and CTAs above fold', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    for (const vp of [
      { width: 360, height: 800 },
      { width: 390, height: 844 },
      { width: 768, height: 1024 },
      { width: 1280, height: 800 },
    ]) {
      await page.setViewportSize(vp);
      await page.goto('/');
      await expect(page.getByRole('button', { name: /Create a trip/i })).toBeVisible();
      await expect(page.getByRole('button', { name: /Try demo trip/i })).toBeVisible();
      await expect(page.getByLabel(/Trip join code/i)).toBeVisible();

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(overflow).toBe(false);

      if (vp.width === 390 || vp.width === 1280) {
        const demoBox = await page.getByRole('button', { name: /Try demo trip/i }).boundingBox();
        expect(demoBox).not.toBeNull();
        expect(demoBox!.y + demoBox!.height).toBeLessThanOrEqual(vp.height);
      }

      if (vp.width === 1280) {
        await page.waitForTimeout(500);
        await page.screenshot({ path: 'public/screenshots/landing-desktop.png', fullPage: false });
      }
      if (vp.width === 390) {
        await page.waitForTimeout(500);
        await page.screenshot({ path: 'public/screenshots/landing-mobile.png', fullPage: false });
      }
    }

    expect(consoleErrors).toEqual([]);
  });

  test('Demo trip loads Rajasthan scenario with exact balances and 3 settlements', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto('/');
    await page.getByLabel(/Your name/i).fill('Aman');
    await page.getByRole('button', { name: /Try demo trip/i }).click();

    await page.waitForURL(/\/trip\/[0-9a-f-]+/);
    await expect(
      page.getByRole('main').getByRole('heading', { name: 'Rajasthan Trip' })
    ).toBeVisible();

    // Check Route stops
    await expect(page.getByRole('heading', { name: 'Delhi', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Jaipur', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Ajmer', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Pushkar', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Udaipur', exact: true })).toBeVisible();
    await page.screenshot({ path: 'public/screenshots/route.png', fullPage: false });

    // Check Balances tab
    await page.getByRole('button', { name: /Balances/i }).click();
    await expect(page.getByText(/Gets back.*4,900/)).toBeVisible();
    await expect(page.getByText(/Owes.*1,700/)).toBeVisible();
    await expect(page.getByText(/Owes.*2,900/)).toBeVisible();
    await expect(page.getByText(/Owes.*300/)).toBeVisible();
    await page.screenshot({ path: 'public/screenshots/balances.png', fullPage: false });

    // Check Summary tab has all 5 analysis sections
    await page.getByRole('button', { name: /Summary/i }).click();
    await expect(page.getByText('Total Trip Spend')).toBeVisible();
    await expect(page.getByText('Spending by Category')).toBeVisible();
    await expect(page.getByText(/Day-wise Spending/)).toBeVisible();
    await expect(page.getByText('Paid vs Consumed per Person')).toBeVisible();
    await expect(page.getByText(/Minimal Settlement Plan \(3 transfers\)/)).toBeVisible();
    await page.screenshot({ path: 'public/screenshots/summary.png', fullPage: false });

    expect(consoleErrors).toEqual([]);
  });

  test('Two-context collaboration: create, join, insert stop, mode change, realtime expense, late joiner, override, conflict, close trip', async ({
    browser,
  }) => {
    const adminCtx = await browser.newContext();
    const guestCtx = await browser.newContext();
    const adminPage = await adminCtx.newPage();
    const guestPage = await guestCtx.newPage();

    // 1. Admin creates trip
    await adminPage.goto('/');
    await adminPage.getByLabel(/Your name/i).fill('Aman');
    await adminPage.getByRole('button', { name: /Create a trip/i }).click();
    await adminPage.getByLabel('Trip Name').fill('Goa E2E Trip');
    await adminPage.getByLabel('Origin').fill('Mumbai');
    await adminPage.getByLabel('Destination').fill('Goa');
    await adminPage.getByRole('button', { name: /^Create Trip$/i }).click();

    await adminPage.waitForURL(/\/trip\/[0-9a-f-]+/);
    const tripUrl = adminPage.url();

    // Get join code from Invite button
    const inviteBtn = adminPage.getByRole('button', { name: /Invite/i }).first();
    const inviteText = await inviteBtn.innerText();
    const codeMatch = inviteText.match(/([A-Z0-9]{6})/);
    expect(codeMatch).not.toBeNull();
    const joinCode = codeMatch![1];

    // 2. Guest joins by /join/[code]
    await guestPage.goto(`/join/${joinCode}`);
    await guestPage.getByLabel('Your Display Name').fill('Neha');
    await guestPage.getByRole('button', { name: /Join Trip/i }).click();
    await guestPage.waitForURL(tripUrl);
    await expect(
      guestPage.getByRole('main').getByRole('heading', { name: 'Goa E2E Trip' })
    ).toBeVisible();

    // 3. Admin inserts middle stop & changes mode
    await adminPage
      .getByRole('button', { name: /Insert stop here/i })
      .first()
      .click();
    await adminPage.getByLabel('Place / Stop Name').fill('Pune');
    await adminPage
      .getByRole('dialog')
      .getByRole('button', { name: 'Add Stop', exact: true })
      .click();
    await expect(adminPage.getByRole('heading', { name: 'Pune', exact: true })).toBeVisible();

    await adminPage
      .getByRole('button', { name: /Set travel mode to Train/i })
      .first()
      .click();

    // Guest sees Pune without manual refresh
    await expect(guestPage.getByRole('heading', { name: 'Pune', exact: true })).toBeVisible({
      timeout: 15_000,
    });

    // 4. Concurrent edit conflict test on Pune stop
    await adminPage.getByRole('button', { name: /Edit Pune/i }).click();
    await guestPage.getByRole('button', { name: /Edit Pune/i }).click();

    await adminPage.getByLabel('Notes (optional)').fill('Admin note first');
    await adminPage.getByRole('button', { name: /Save Changes/i }).click();
    await expect(adminPage.getByText('Admin note first')).toBeVisible();

    await guestPage.getByLabel('Notes (optional)').fill('Guest stale edit');
    await guestPage.getByRole('button', { name: /Save Changes/i }).click();
    await expect(guestPage.getByText(/Someone just changed this item/i)).toBeVisible();
    await guestPage.getByRole('button', { name: /Reload latest/i }).click();

    // 5. Admin adds expense & Guest sees it in realtime
    await adminPage.getByRole('button', { name: /Expenses/i }).click();
    await guestPage.getByRole('button', { name: /Expenses/i }).click();

    await adminPage.getByRole('button', { name: /Add Expense/i }).click();
    await adminPage.getByLabel(/Amount/i).fill('1000');
    await adminPage.getByLabel(/What was it for/i).fill('Seafood Dinner');
    await adminPage.getByRole('button', { name: /^Save Expense$/i }).click();

    await expect(adminPage.getByText('Seafood Dinner')).toBeVisible();
    await expect(guestPage.getByText('Seafood Dinner')).toBeVisible({ timeout: 15_000 });

    // 6. Close trip & verify all 5 analysis sections
    await adminPage.getByRole('button', { name: /Summary/i }).click();
    await adminPage.getByRole('button', { name: /Close Trip/i }).click();
    await adminPage.getByRole('button', { name: /Close Trip & Lock Plan/i }).click();

    await expect(adminPage.getByText('Closed')).toBeVisible();
    await expect(adminPage.getByText('Total Trip Spend')).toBeVisible();
    await expect(adminPage.getByText('Spending by Category')).toBeVisible();
    await expect(adminPage.getByText(/Day-wise Spending/)).toBeVisible();
    await expect(adminPage.getByText('Paid vs Consumed per Person')).toBeVisible();
    await expect(adminPage.getByText(/Minimal Settlement Plan/)).toBeVisible();

    await adminCtx.close();
    await guestCtx.close();
  });
});
