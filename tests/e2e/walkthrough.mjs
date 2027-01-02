// Run against a loopback app and Supabase. PLAYWRIGHT_MODULE_PATH can point to a local playwright-core installation.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { createClient } from '@supabase/supabase-js';
import { WALKTHROUGH_STEPS } from '../../src/lib/features/walkthrough/walkthrough-steps.js';

const { HUDDL_TEST_URL, HUDDL_TEST_ADMIN_KEY, PLAYWRIGHT_MODULE_PATH, HUDDL_BROWSER_EXECUTABLE } = process.env;
const app = new URL(process.env.HUDDL_TEST_APP_URL ?? 'http://127.0.0.1:5174');
const api = new URL(HUDDL_TEST_URL);
const loopback = (url) => ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
assert.ok(loopback(api) && loopback(app), 'Use local test infrastructure');
const require = createRequire(import.meta.url);
const { chromium } = require(PLAYWRIGHT_MODULE_PATH ?? 'playwright-core');
const admin = createClient(api.href, HUDDL_TEST_ADMIN_KEY, {auth:{persistSession:false,autoRefreshToken:false}});
const email = `walkthrough-${randomUUID()}@example.com`;
const password = `Synthetic-QA9!-${randomUUID()}`;
const { data, error } = await admin.auth.admin.createUser({email,password,email_confirm:true,user_metadata:{display_name:'Walkthrough QA'}});
assert.ifError(error);
const searchName = 'Search fixture ' + randomUUID();
const { data: searchFixture, error: searchError } = await admin.auth.admin.createUser({
  email: `search-${randomUUID()}@example.com`, password, email_confirm:true,
  user_metadata:{display_name:searchName}
});
assert.ifError(searchError);
const outcomeKey = 'huddl:walkthrough:v1:' + data.user.id;
const browser = await chromium.launch({executablePath:HUDDL_BROWSER_EXECUTABLE,headless:true});
const screenshots = 'output/walkthrough';
await mkdir(screenshots,{recursive:true});
let phase = '';

try {
  for (const width of [320,360,390,430,1024]) {
    const context = await browser.newContext({viewport:{width,height:width === 320 ? 640 : 800},isMobile:width < 500,hasTouch:width < 500,reducedMotion:width === 430 ? 'reduce' : 'no-preference'});
    const page = await context.newPage();
    const mutations = [];
    const pageErrors = [];
    page.on('pageerror',error=>pageErrors.push(error.message));
    let duringTour = false;
    await page.route('**/rest/v1/**',async route=>{
      const request = route.request();
      const url = new URL(request.url());
      assert.equal(url.origin,api.origin);
      if (duringTour && !['GET','HEAD','OPTIONS'].includes(request.method()) && !url.pathname.startsWith('/rest/v1/rpc/get_')) {
        mutations.push(request.method() + ' ' + url.pathname);
        await route.abort();
      } else if (width === 320 && url.pathname.endsWith('/get_discoverable_events_page')) {
        await route.fulfill({json:[]});
      } else if (width === 320 && url.pathname === '/rest/v1/sports' && url.searchParams.get('select') === 'name') {
        await route.fulfill({status:503,json:{message:'Synthetic catalog outage'}});
      } else await route.continue();
    });

    phase = width + ' login';
    if (width === 430) {
      await page.goto(new URL('/reset-password',app).href,{waitUntil:'networkidle'});
      await page.getByRole('button',{name:'Request a new reset link'}).click();
      await page.getByRole('heading',{name:'Request a reset link'}).waitFor();
      assert.ok(await page.getByLabel('Email',{exact:true}).evaluate(element=>element===document.activeElement));
      assert.equal(await page.locator('input[type=password]').count(),0);
    }
    await page.goto(new URL('/login',app).href,{waitUntil:'networkidle'});
    await page.getByText('Sign in with email',{exact:true}).click();
    await page.locator('input[type=email]').fill(email);
    await page.locator('input[type=password]').fill(password);
    await page.getByRole('button',{name:'Log in',exact:true}).click();
    const workspace = page.locator('.app-shell:not([data-tour-scene])');
    const dialog = page.getByRole('dialog');
    const step = (id) => page.locator(`[data-tour-step="${id}"]`);
    let preservedQuery;
    if (width === 320) {
      await page.waitForURL('**/onboarding');
      assert.deepEqual(await page.getByRole('heading').allTextContents(), ['Choose your sports']);
      const sport = page.getByRole('button',{name:'Football',exact:true});
      await sport.click();
      assert.equal(await sport.getAttribute('aria-pressed'),'true');
      const skill = page.getByRole('combobox',{name:'Football skill level'});
      await skill.selectOption('Beginner');
      assert.equal(await skill.inputValue(),'Beginner');
      assert.equal(await page.getByRole('button',{name:'Start with Football'}).count(),0);
      await page.getByRole('button',{name:'Find games'}).click();
      await workspace.getByRole('heading',{name:'Find your next game.'}).waitFor();
      assert.equal(await dialog.count(),0,'The tour must be optional on first launch');
      await page.getByRole('button',{name:'Take the tour',exact:true}).click();
      await step('welcome').waitFor();
      duringTour = true;
    } else {
      await page.waitForURL(app.href);
      await workspace.getByRole('heading',{name:'Find your next game.'}).waitFor();
      assert.equal(await dialog.count(),0,'Returning users must start on Home');
      preservedQuery = 'Park';
      await workspace.getByRole('textbox',{name:'Search games'}).fill(preservedQuery);
      await workspace.getByRole('button',{name:'Profile',exact:true}).first().click();
      const replay = workspace.getByRole('button',{name:/App walkthrough/});
      await replay.click();
      await step('welcome').waitFor();
      duringTour = true;
      if (width === 360) {
        await page.keyboard.press('Tab');
        assert.ok(await dialog.evaluate(el=>el.contains(document.activeElement)));
        await page.keyboard.press('Escape');
        await dialog.waitFor({state:'hidden'});
        assert.ok(await replay.evaluate(el=>el===document.activeElement));
        assert.equal(await page.evaluate(key=>localStorage.getItem(key),outcomeKey),'skipped');
        await replay.click();
        await step('welcome').waitFor();
      }
    }

    async function bounds(id, target) {
      await page.waitForFunction(({id,target})=>{
        const card = document.querySelector(`[data-tour-step="${id}"]`);
        const spot = document.querySelector('[data-tour-spotlight]');
        if (!card || Boolean(spot) !== Boolean(target)) return false;
        const rect = card.getBoundingClientRect();
        if (rect.left < 0 || rect.top < 0 || rect.right > innerWidth || rect.bottom > innerHeight) return false;
        const controlsFit = [...card.querySelectorAll('button')].every(button => {
          const control = button.getBoundingClientRect();
          return control.top >= rect.top && control.bottom <= rect.bottom;
        });
        if (!controlsFit) return false;
        if (!spot) return true;
        const border = getComputedStyle(spot);
        if (border.borderTopStyle !== 'solid' || parseFloat(border.borderTopWidth) < 3) return false;
        const anchor = spot.getBoundingClientRect();
        const highlighted = document.querySelector(`[data-tour-scene] [data-tour="${target}"]`)?.getBoundingClientRect();
        if (!highlighted || anchor.left > Math.max(0, highlighted.left) || anchor.top > Math.max(0, highlighted.top) ||
          anchor.right < Math.min(innerWidth, highlighted.right) || anchor.bottom < Math.min(innerHeight, highlighted.bottom)) return false;
        return rect.right <= anchor.left || rect.left >= anchor.right || rect.bottom <= anchor.top || rect.top >= anchor.bottom;
      },{id,target},{timeout:6000});
    }

    for (const definition of WALKTHROUGH_STEPS) {
      const id = definition.id;
      phase = width + ' ' + id;
      await step(id).waitFor();
      await bounds(id,definition.target);
      assert.deepEqual(await dialog.getByRole('heading').allTextContents(), [definition.title]);
      assert.equal(await dialog.locator('p').count(), 0);
      if (width === 430) {
        assert.ok(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches));
        assert.equal(await dialog.getByRole('heading').evaluate(el => getComputedStyle(el).animationName), 'none');
        assert.equal(await page.locator('[data-tour-shade]').evaluate(el => getComputedStyle(el).animationName), 'none');
      }
      if (id === 'welcome' && width === 320) {
        await page.screenshot({path:`${screenshots}/welcome-320.png`,animations:'disabled'});
      }
      assert.ok(await workspace.evaluate(el=>el.hidden && el.inert));
      if (id === 'cards' && width === 320) {
        await page.locator('[data-tour-scene] [data-tour="event-card"]').filter({hasText:'Example · Park football'}).waitFor();
        // A missing target should not hide the controls or block progress.
        await page.locator('[data-tour-scene] [data-tour="event-card"]').evaluate(el=>el.style.display='none');
        await bounds(id,undefined);
      }
      if (id === 'cards' && width === 390) {
        const before = await page.locator('[data-tour-spotlight]').boundingBox();
        await page.evaluate(()=>window.scrollBy(0,40));
        await page.waitForFunction(y => {
          const rect = document.querySelector('[data-tour-spotlight]')?.getBoundingClientRect();
          return rect && Math.abs(rect.top-y)>10;
        },before.y,{timeout:4000});
        await bounds(id,definition.target);
      }
      if (definition.action) {
        await dialog.getByRole('button',{name:definition.action.label,exact:true}).click();
        const alternateMarker = {
          filters:'[data-tour="advanced-filters"]',
          access:'[data-tour="join-game"]',
          create:'[data-tour="event-editor"]',
          tournaments:'[data-tour="tournament-bracket"]',
          events:'[aria-label="Event lists"] [aria-selected="true"]',
          profile:'[data-tour="profile-quick-access"]'
        }[id];
        const marker = page.locator('[data-tour-scene] ' + alternateMarker);
        await marker.waitFor();
        await bounds(id,definition.action.alternateTarget ?? definition.target);
        if (id === 'access') {
          assert.match(await marker.innerText(),/Request to join/);
          await marker.locator('button').evaluate(button=>button.click());
        } else if (id === 'create') {
          await page.locator('[data-tour-scene] .event-editor-sheet button.primary').evaluate(button=>button.click());
          await marker.waitFor();
        } else if (id === 'events') {
          assert.equal(await marker.innerText(),'Hosted');
        }
        if ((width === 360 && id === 'filters') || (width === 390 && id === 'create')) {
          await page.screenshot({path:`${screenshots}/${id}-${width}.png`,animations:'disabled'});
        }
        await dialog.getByRole('button',{name:definition.action.alternateLabel,exact:true}).click();
        await bounds(id,definition.target);
      }
      if (width === 1024 && id === 'profile') {
        await page.screenshot({path:`${screenshots}/profile-1024.png`,animations:'disabled'});
      }
      if (id === 'complete') {
        await dialog.getByRole('button',{name:'Back',exact:true}).click();
        await step('profile').waitFor();
        await page.keyboard.press('ArrowRight');
        await step('complete').waitFor();
        await dialog.getByRole('button',{name:'Finish',exact:true}).click();
      } else {
        await dialog.getByRole('button',{name:id === 'welcome' ? 'Start tour' : 'Next',exact:true}).click();
      }
    }
    await dialog.waitFor({state:'hidden'});
    await workspace.getByRole('heading',{name:'Find your next game.'}).waitFor();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));
    if (width === 320) await page.screenshot({path:`${screenshots}/home-review-320.png`,animations:'disabled'});
    if (preservedQuery) assert.equal(await workspace.getByRole('textbox',{name:'Search games'}).inputValue(),preservedQuery);
    assert.equal(await page.evaluate(key=>localStorage.getItem(key),outcomeKey),'completed');
    assert.deepEqual(mutations,[]);
    duringTour = false;
    if (width === 360) {
      phase = '360 notifications keyboard';
      const trigger = workspace.getByRole('button', {name:'Notifications',exact:true});
      await trigger.focus();
      await page.keyboard.press('Enter');
      const sheet = workspace.getByRole('dialog', {name:'Notifications'});
      await sheet.waitFor();
      await page.keyboard.press('Tab');
      assert.ok(await sheet.evaluate(el=>el.contains(document.activeElement)));
      await page.keyboard.press('Shift+Tab');
      assert.ok(await sheet.evaluate(el=>el.contains(document.activeElement)));
      await page.keyboard.press('Escape');
      await sheet.waitFor({state:'hidden'});
      assert.ok(await trigger.evaluate(el=>el === document.activeElement));
      phase = '360 server-side player search';
      await workspace.getByRole('button', {name:'Friends',exact:true}).click();
      await workspace.getByRole('textbox', {name:'Search people'}).fill(searchName);
      await workspace.getByRole('button', {name:new RegExp(searchName)}).waitFor();
    }
    if (width === 390) {
      phase = '390 event editor short viewport';
      await page.setViewportSize({width,height:485});
      const create = workspace.getByRole('button',{name:'Create event',exact:true});
      await create.click();
      const editor = page.getByRole('dialog',{name:'Create event',exact:true});
      await editor.getByRole('button',{name:'Create event',exact:true}).click();
      await editor.getByText('Enter a game title.',{exact:true}).waitFor();
      assert.ok(await editor.getByLabel('Title',{exact:true}).evaluate(element=>element===document.activeElement));
      const location = editor.getByLabel('Location',{exact:true});
      await location.scrollIntoViewIfNeeded();
      assert.ok(await location.evaluate(element=>element.getBoundingClientRect().bottom <=
        element.closest('[role="dialog"]').querySelector('.sheet-footer').getBoundingClientRect().top));
      assert.ok(await workspace.locator('[data-workspace-background]').evaluate(el=>el.inert));
      await page.screenshot({path:`${screenshots}/editor-review-390.png`,animations:'disabled'});
      await page.keyboard.press('Escape');
      await editor.waitFor({state:'hidden'});
      await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label') === 'Create event');
      assert.equal(await workspace.getByText('Enter a game title.',{exact:true}).count(),0);

      phase = '390 discovery request error';
      await page.route('**/rpc/get_discoverable_events_page',async route => {
        await route.fulfill({status:503,json:{message:'Synthetic discovery outage'}});
      });
      await page.reload();
      await workspace.getByText('Couldn’t load games',{exact:true}).waitFor();
      assert.equal(await workspace.getByText('No games right now',{exact:true}).count(),0);
      const retry = workspace.getByRole('button',{name:'Try again',exact:true});
      await retry.scrollIntoViewIfNeeded();
      assert.ok(await retry.evaluate(element=>element.getBoundingClientRect().bottom <=
        document.querySelector('.app-shell nav').getBoundingClientRect().top));
      await page.screenshot({path:`${screenshots}/discovery-error-review-390.png`,animations:'disabled'});
    }
    assert.deepEqual(pageErrors,[]);
    console.log(`${width}px passed all ${WALKTHROUGH_STEPS.length} steps, preview interactions and zero write attempts.`);
    await context.close();
  }
} catch(error) {
  console.error('Walkthrough check failed during ' + phase);
  throw error;
} finally {
  await browser.close();
  const {error: cleanupError} = await admin.auth.admin.deleteUser(data.user.id);
  assert.ifError(cleanupError);
  const {error: searchCleanupError} = await admin.auth.admin.deleteUser(searchFixture.user.id);
  assert.ifError(searchCleanupError);
}
