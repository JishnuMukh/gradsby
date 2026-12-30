import { readFileSync } from 'node:fs';
import type { Locator, Page } from '@playwright/test';
import { expect, test } from './extension';

function courseCard(page: Page, id: string): Locator {
  return page.locator(`.react-flow__node-course[data-id="${id}"]`);
}

async function center(locator: Locator): Promise<{ x: number; y: number }> {
  const box = await locator.boundingBox();
  if (!box) throw new Error('Element is not visible.');
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

async function dragCourse(page: Page, id: string, columnName: RegExp) {
  await page.waitForTimeout(600);
  const from = await center(courseCard(page, id));
  const to = await center(page.getByRole('region', { name: columnName }));
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, from.y, { steps: 12 });
  await page.mouse.up();
}

test('compares every plan against the standard one', async ({ planner }) => {
  await expect(planner.getByRole('radio', { name: /Standard/ })).toBeChecked();
  await expect(planner.getByRole('radio', { name: /Early, heavier terms.*−\$/ })).toBeVisible();
  await planner.getByText('All plans').click();
  await expect(planner.getByRole('table')).toContainText('Extended');
});

test('dragging a course before its prerequisite reports the problem and can be undone', async ({
  planner,
}) => {
  await dragCourse(planner, 'CS 350', /^Spring 2027/);
  const problems = planner.getByRole('region', { name: 'Schedule problems' });
  await expect(problems).toContainText('CS 350 needs CS 201');
  await expect(planner.getByRole('radio', { name: /Custom/ })).toBeChecked();
  await expect(planner.getByText('Out of order').first()).toBeVisible();

  await planner.getByRole('button', { name: 'Undo' }).click();
  await expect(problems).toHaveCount(0);
  await expect(planner.getByRole('radio', { name: /Standard/ })).toBeChecked();
});

test('dragging into a summer switches summers on', async ({ planner }) => {
  await dragCourse(planner, 'STAT 301', /^Summer 2027/);
  await expect(planner.getByRole('checkbox', { name: 'Summers' })).toBeChecked();
  await expect(planner.getByRole('region', { name: /^Summer 2027, 1 course/ })).toBeVisible();
});

test('arrow keys move a focused course to the next term', async ({ planner }) => {
  await courseCard(planner, 'STAT 301').focus();
  await planner.keyboard.press('ArrowRight');
  await expect(planner.getByRole('region', { name: /^Summer 2027, 1 course/ })).toBeVisible();
});

test('a 6-credit final term shows the exact loan, Pell and scholarship effects', async ({
  planner,
}) => {
  await planner.getByRole('button', { name: 'Data and settings' }).click();
  await planner.getByRole('button', { name: 'Paste courses' }).isVisible();
  const courses = ['A 101', 'A 102', 'A 103', 'A 104'].map((code) => `${code} | Fall | 3 | | Fall`);
  const spring = ['B 101', 'B 102'].map((code) => `${code} | Spring | 3 | needs A 101 | Spring`);
  await planner.getByRole('textbox').fill([...courses, ...spring].join('\n'));
  await planner.getByLabel(/Credits you already have/).fill('60');
  await planner.getByRole('button', { name: 'Plan these courses' }).click();
  await planner.getByRole('button', { name: 'Edit aid' }).click();
  await planner.getByRole('checkbox', { name: 'Include a Pell Grant' }).check();
  await planner.getByRole('button', { name: 'Add scholarship' }).click();
  await planner.keyboard.press('Escape');
  const aid = planner.getByRole('region', { name: 'Financial aid effects' });
  await expect(aid).toContainText('Pell drops to 50%');
  await expect(aid).toContainText('75%: $4,125 subsidized, $1,500 unsubsidized');
  await expect(aid).toContainText('scholarship');
});

test('an impossible finish date shows no savings and offers the earliest one', async ({
  planner,
}) => {
  await planner.getByRole('button', { name: /Graduate by May 2028/ }).click();
  await planner.getByRole('button', { name: /Graduate by Dec 2027/ }).click();
  await expect(planner.getByRole('radio', { name: /Custom.*6 courses not placed/ })).toBeChecked();
  await planner.getByRole('button', { name: 'Use that date' }).click();
  await expect(planner.getByRole('radio', { name: /Custom.*May 2028.*−\$9,028/ })).toBeChecked();
});

test('a course marked done leaves the plan, and undo brings it back', async ({ planner }) => {
  await courseCard(planner, 'STAT 301').click();
  await planner.getByText('Already done').click();
  await expect(courseCard(planner, 'STAT 301')).toContainText('Done');
  await planner.getByRole('button', { name: 'Undo' }).click();
  await expect(courseCard(planner, 'STAT 301')).toContainText('3 cr');
});

test('a course can be added and removed again', async ({ planner }) => {
  await planner.getByRole('button', { name: 'Add course' }).click();
  await planner.getByLabel('Code').fill('art 101');
  await planner.getByRole('button', { name: 'Add course' }).last().click();
  await expect(courseCard(planner, 'ART 101')).toBeVisible();
  await expect(planner.getByRole('button', { name: 'Add course' })).toBeFocused();
  await expect(planner.getByRole('region', { name: 'Missing information' })).toContainText(
    'more credits than your degree needs',
  );
  await courseCard(planner, 'ART 101').click();
  await planner.getByRole('button', { name: 'Not needed' }).click();
  await expect(courseCard(planner, 'ART 101')).toHaveCount(0);
  await expect(planner.getByRole('region', { name: 'Last change' })).toBeFocused();
});

test('the keyboard opens details, moves a course and returns to its card', async ({ planner }) => {
  const card = courseCard(planner, 'STAT 301');
  await card.focus();
  await planner.keyboard.press('Enter');
  await expect(planner.getByRole('region', { name: /STAT 301/ })).toBeFocused();
  await planner.keyboard.press('Escape');
  await expect(card).toBeFocused();
  await planner.keyboard.press('ArrowRight');
  await expect(planner.getByText('STAT 301 moved to Summer 2027')).toBeVisible();
});

test('a later start moves every plan', async ({ planner }) => {
  await planner.getByLabel('Start').selectOption('2027-Fall');
  await expect(planner.getByRole('region', { name: /^Spring 2027/ })).toHaveCount(0);
  await expect(planner.getByRole('region', { name: /^Fall 2027, [1-9]/ })).toBeVisible();
});

test('exports JSON that imports back to the same plan', async ({ planner }) => {
  await planner.getByRole('button', { name: 'Data and settings' }).click();
  const pending = planner.waitForEvent('download');
  await planner.getByRole('button', { name: 'Save plan' }).click();
  const file = await (await pending).path();
  expect(readFileSync(file, 'utf8')).toContain('gradsby-workspace');
  await planner.getByLabel('Open saved plan').setInputFiles(file);
  await expect(planner.getByRole('dialog')).toHaveCount(0);
  await expect(planner.getByRole('radio', { name: /Standard.*\$34,609/ })).toBeChecked();
});

test('all sheets open, and text meets WCAG AA contrast in both themes', async ({ planner }) => {
  for (const name of ['Edit costs', 'Edit aid', 'Data and settings']) {
    await planner.getByRole('button', { name }).click();
    await expect(planner.getByRole('dialog')).toBeVisible();
    await planner.keyboard.press('Escape');
    await expect(planner.getByRole('dialog')).toHaveCount(0);
  }
  for (const theme of ['light', 'dark']) {
    await planner.evaluate((value) => {
      document.documentElement.dataset.theme = value;
      // Colours fade between themes. Measuring halfway would report a mix nobody reads.
      return Promise.all(document.getAnimations().map((fade) => fade.finished)).then(
        (fades) => fades.length,
      );
    }, theme);
    expect(await lowContrastText(planner), `${theme} theme`).toEqual([]);
  }
});

/** Compares each visible text node with the nearest opaque background behind it. */
function lowContrastText(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    if (!canvas) throw new Error('No 2D canvas.');
    // Reading a pixel back is slow and a page uses few colors, so each is measured once.
    const measured = new Map<string, number[]>();
    const channels = (color: string): number[] => {
      const known = measured.get(color);
      if (known) return known;
      canvas.clearRect(0, 0, 1, 1);
      canvas.fillStyle = color;
      canvas.fillRect(0, 0, 1, 1);
      const pixel = [...canvas.getImageData(0, 0, 1, 1).data];
      measured.set(color, pixel);
      return pixel;
    };
    const luminance = (color: number[]) =>
      color.slice(0, 3).reduce((sum, value, index) => {
        const share = value / 255;
        const linear = share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
        return sum + linear * ([0.2126, 0.7152, 0.0722][index] ?? 0);
      }, 0);
    const background = (element: Element | null): number[] => {
      for (let node = element; node; node = node.parentElement) {
        const color = channels(getComputedStyle(node).backgroundColor);
        if ((color[3] ?? 0) > 250) return color;
      }
      return [255, 255, 255, 255];
    };
    const failures = new Set<string>();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const element = walker.currentNode.parentElement;
      const text = walker.currentNode.textContent?.trim();
      if (!element || !text || element.closest(':disabled, script, .react-flow__attribution'))
        continue;
      if (!element.checkVisibility()) continue;
      const pair = [
        luminance(channels(getComputedStyle(element).color)),
        luminance(background(element)),
      ];
      const ratio = (Math.max(...pair) + 0.05) / (Math.min(...pair) + 0.05);
      if (ratio < 4.5) failures.add(`${ratio.toFixed(2)} ${text}`);
    }
    return [...failures];
  });
}
