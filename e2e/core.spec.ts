import { expect, test, type Page } from '@playwright/test';

// Freeze "now" on a real study day (Tuesday of week 1) so results don't depend on the run date.
const NOW = new Date('2026-12-08T08:00:00+05:30');

async function open(page: Page, path = '/') {
  await page.clock.setFixedTime(NOW);
  await page.goto(`/#${path}`);
}

test.describe.configure({ mode: 'serial' });

test('overview answers "what should I do today"', async ({ page }) => {
  await open(page);
  await expect(page.getByRole('heading', { name: /Good morning, Ganesh/ })).toBeVisible();
  await expect(page.getByText('Week 1 of 12')).toBeVisible();
  await expect(page.getByText('Next up')).toBeVisible();
  await expect(page.getByText('Users, groups and permissions').first()).toBeVisible();
  await page.screenshot({ path: 'e2e/.results/overview-desktop.png', fullPage: true });
});

test('a task can be added, started, completed and survives reload', async ({ page }) => {
  await open(page, '/today');
  await page.getByRole('button', { name: 'Add task' }).click();
  await page.getByPlaceholder(/Write a systemd unit/).fill('E2E personal task');
  await page.getByRole('button', { name: 'Add task' }).last().click();
  const row = page.locator('div.group', { hasText: 'E2E personal task' });
  await expect(row).toBeVisible();

  await row.getByRole('button', { name: 'Start' }).click();
  await expect(row.getByRole('button', { name: 'Pause' })).toBeVisible();
  await row.getByRole('button', { name: 'Mark as done' }).click();
  await expect(row.getByRole('button', { name: 'Mark as not done' })).toBeVisible();

  await page.reload();
  await expect(page.locator('div.group', { hasText: 'E2E personal task' }).getByRole('button', { name: 'Mark as not done' })).toBeVisible();
  await page.screenshot({ path: 'e2e/.results/today-desktop.png', fullPage: true });
});

test('missed tasks get a catch-up plan that leaves Sunday free', async ({ page }) => {
  await open(page, '/today'); // Tuesday: Monday's three tasks are open
  await expect(page.getByText(/3\s*earlier tasks are still open/)).toBeVisible();
  await page.getByRole('button', { name: 'Plan catch-up' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('Catch-up plan')).toBeVisible();
  await expect(dialog.getByText(/^Sun/)).toHaveCount(0);
  await expect(dialog.getByText(/Deferred \(\d+\)/)).toBeVisible(); // plan is full: normal limits can't fit everything
  await dialog.getByLabel(/I can stretch this week/).check();
  await expect(dialog.getByText('Rescheduled (3)')).toBeVisible(); // stretch fits all three
  await expect(dialog.getByText(/Deferred/)).toHaveCount(0);
  await page.screenshot({ path: 'e2e/.results/catch-up.png' });
  await dialog.getByRole('button', { name: 'Apply plan' }).click();
  await expect(page.getByText(/earlier tasks? (are|is) still open/)).toHaveCount(0);
});

test('skip asks for a reason and keeps the task visible', async ({ page }) => {
  await open(page, '/today');
  const row = page.locator('div.group', { hasText: 'Processes and packages' });
  await row.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('button', { name: 'Skip with reason' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Skip' }).click();
  await expect(row.getByText(/Skipped: Work overran/)).toBeVisible();
});

test('daily quiz: answers autosave, MCQ auto-scores, written answers are self-graded', async ({ page }) => {
  await open(page, '/quiz');
  await page.getByRole('button', { name: 'Start quiz' }).click();
  await expect(page).toHaveURL(/#\/quiz\/qa_/);

  // answer every question: first option for MCQ, short text for written
  const pills = page.getByRole('button', { name: /^Question \d+$/ });
  await expect(pills.first()).toBeVisible(); // the quiz page is lazy-loaded
  const n = await pills.count();
  expect(n).toBeGreaterThanOrEqual(4);
  for (let i = 0; i < n; i++) {
    await pills.nth(i).click();
    const radios = page.getByRole('radio');
    if (await radios.count()) await radios.first().check();
    else await page.locator('textarea').first().fill(`My answer ${i + 1}`);
  }
  await page.waitForTimeout(600); // debounce
  await page.reload(); // autosave check: every answer must survive a reload
  await expect(pills.first()).toBeVisible();
  for (let i = 0; i < n; i++) {
    await pills.nth(i).click();
    const radios = page.getByRole('radio');
    if (await radios.count()) await expect(radios.first()).toBeChecked();
    else await expect(page.locator('textarea').first()).toHaveValue(`My answer ${i + 1}`);
  }

  await page.getByRole('button', { name: 'Finish and see answers' }).click();
  await page.getByRole('button', { name: 'Submit' }).click();
  await expect(page.getByText('Reference').first()).toBeVisible();

  const partials = page.getByRole('button', { name: 'Partial' });
  const p = await partials.count();
  for (let i = 0; i < p; i++) await partials.nth(i).click();
  await expect(page.getByText(/^Score \d+%/)).toBeVisible();
  await expect(page.getByText('Added to revision:')).toBeVisible();
  await page.screenshot({ path: 'e2e/.results/quiz-review.png', fullPage: true });

  // the weak concepts are due the next day in the revision centre
  await page.goto('/#/revision');
  await expect(page.getByText('Nothing due')).toBeVisible();
  await page.clock.setFixedTime(new Date('2026-12-09T08:00:00+05:30'));
  await page.reload();
  await page.getByRole('button', { name: /Review \d+ due/ }).click();
  // wait for the card to render (written card shows "Show answer", MCQ card shows options) before branching
  const showAnswer = page.getByRole('button', { name: 'Show answer' });
  const mcqOption = page.locator('button.block').first();
  await expect(showAnswer.or(mcqOption)).toBeVisible();
  if (await showAnswer.isVisible()) await showAnswer.click();
  else await mcqOption.click(); // multiple-choice card: pick an option
  await expect(page.getByText('How well did you recall it?')).toBeVisible();
  await page.screenshot({ path: 'e2e/.results/revision.png', fullPage: true });
  await page.getByRole('button', { name: /^Good/ }).click();
});

test('notes: quick capture, technical markdown and sticky board persist', async ({ page }) => {
  await open(page, '/notes');
  await page.getByPlaceholder(/Capture a thought/).fill('ss -ltnp shows listening sockets #networking');
  await page.keyboard.press('Enter');
  await expect(page.getByText('ss -ltnp shows listening sockets')).toBeVisible();

  await page.getByRole('tab', { name: 'Technical notes' }).click();
  await page.locator('button:has(svg.lucide-plus)').first().click();
  await page.getByPlaceholder('Title').fill('systemd basics');
  await page.locator('textarea').first().fill('## Units\n\n```bash\nsystemctl status nginx\n```');
  await page.waitForTimeout(800);
  await page.getByRole('tab', { name: 'Preview' }).click();
  await expect(page.locator('.prose-rb h2', { hasText: 'Units' })).toBeVisible();
  await expect(page.locator('.prose-rb pre code')).toContainText('systemctl status nginx');

  await page.getByRole('tab', { name: 'Sticky board' }).click();
  await page.getByRole('button', { name: 'Sticky' }).click();
  await page.getByPlaceholder('Write…').first().fill('Book AWS budget alert before week 7');
  await page.waitForTimeout(600);
  await page.reload();
  await expect(page.getByPlaceholder('Write…').first()).toHaveValue('Book AWS budget alert before week 7');
  await page.screenshot({ path: 'e2e/.results/notes-board.png' });
});

test('roadmap shows 12 weeks and week detail', async ({ page }) => {
  await open(page, '/roadmap');
  await expect(page.getByText(/^W\d+$/)).toHaveCount(12);
  await page.getByText('Kubernetes on kind', { exact: false }).first().click();
  await expect(page.getByText('Deliverable that closes the week')).toBeVisible();
  await expect(page.getByText(/More than one week behind here/)).toBeVisible();
  await page.screenshot({ path: 'e2e/.results/roadmap-week.png', fullPage: true });
});

test('analytics, settings and dark mode render', async ({ page }) => {
  await open(page, '/analytics');
  await expect(page.getByText('Planned vs focused hours')).toBeVisible();
  await page.screenshot({ path: 'e2e/.results/analytics.png', fullPage: true });
  await page.goto('/#/settings');
  await page.getByRole('tab', { name: 'Dark' }).click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.goto('/#/');
  await page.screenshot({ path: 'e2e/.results/overview-dark.png', fullPage: true });
});

test('command palette navigates with the keyboard', async ({ page }) => {
  await open(page);
  await expect(page.getByRole('heading', { name: /Good morning/ })).toBeVisible();
  await page.keyboard.press('Control+k');
  await page.getByPlaceholder(/Type a command/).fill('revision');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#\/revision/);
});

test('backup download produces a valid file', async ({ page }) => {
  await open(page, '/settings');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download backup' }).click()]);
  const path = await download.path();
  const fs = await import('node:fs');
  const data = JSON.parse(fs.readFileSync(path!, 'utf8'));
  expect(data.format).toBe('runbook-backup');
  expect(data.tables.tasks.length).toBeGreaterThan(100);
});
