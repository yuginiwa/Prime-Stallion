import {test, expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('company profile shows the team and links to the full capabilities', async ({page}) => {
  await page.goto('/about');
  await expect(page.getByText(/August 2021 in Dasmariñas, Cavite/)).toBeVisible();
  const team = page.getByRole('region', {name:'Meet the team'});
  await expect(team.getByRole('listitem')).toHaveCount(6);
  await expect(team).toContainText('Engr. Annalyn Toledo');
  await expect(team).toContainText('President / Construction Project Manager');
  await page.getByRole('link', {name:'Explore all capabilities'}).click();
  const capabilities=page.getByRole('region',{name:'Full capabilities'});
  await expect(capabilities.getByRole('heading',{level:3})).toHaveCount(4);
  await expect(capabilities).toContainText('Cabinet design and fabrication');
  await expect(capabilities).toContainText('Glass, aluminum and steel works');
});

test('portfolio separates completed references from status snapshots and works at phone width', async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  await page.goto('/projects');
  const completed=page.getByRole('region',{name:'Completed project references'});
  const ongoing=page.getByRole('region',{name:'Ongoing in the company profile'});
  await expect(completed.getByText('FPIP–Batangas',{exact:true})).toHaveCount(1);
  await expect(completed.getByText('Amaia Series Vermosa',{exact:true})).toBeVisible();
  await expect(completed.getByText('Amaia Series Nuvali',{exact:true})).toHaveCount(0);
  await expect(ongoing.getByText('Amaia Series Nuvali',{exact:true})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  for(const route of ['/projects','/about','/services']) {
    await page.goto(route);
    const axe=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
    expect(axe.violations.map(x=>x.id),route).toEqual([]);
  }
});
