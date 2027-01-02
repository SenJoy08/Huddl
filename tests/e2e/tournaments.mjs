// Use a loopback app and disposable Supabase stack. Never run against a hosted project.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { createClient } from '@supabase/supabase-js';

const { HUDDL_TEST_URL, HUDDL_TEST_ADMIN_KEY, PLAYWRIGHT_MODULE_PATH, HUDDL_BROWSER_EXECUTABLE } = process.env;
const app = new URL(process.env.HUDDL_TEST_APP_URL ?? 'http://127.0.0.1:5187');
const api = new URL(HUDDL_TEST_URL);
assert.ok([app, api].every(url => ['127.0.0.1', 'localhost'].includes(url.hostname)));
const { chromium } = createRequire(import.meta.url)(PLAYWRIGHT_MODULE_PATH ?? 'playwright-core');
const admin = createClient(api.href, HUDDL_TEST_ADMIN_KEY, {auth:{persistSession:false,autoRefreshToken:false}});
const browser = await chromium.launch({executablePath: HUDDL_BROWSER_EXECUTABLE,headless:true});
const accounts = [];
const output = 'output/tournaments';
await mkdir(output,{recursive:true});

async function account() {
  const email = 'tourney-' + randomUUID() + '@example.com';
  const password = 'Tournament-test-9!' + randomUUID();
  const {data, error} = await admin.auth.admin.createUser({email,password,email_confirm:true});
  assert.ifError(error);
  accounts.push(data.user.id);
  const {error: updated} = await admin.from('profiles').update({sports_setup_complete:true}).eq('id',data.user.id);
  assert.ifError(updated);
  return {email,password};
}

async function login(page, user) {
  await page.goto(new URL('/login',app).href,{waitUntil:'networkidle'});
  await page.getByText('Sign in with email',{exact:true}).click();
  await page.locator('input[type=email]').fill(user.email);
  await page.locator('input[type=password]').fill(user.password);
  await page.getByRole('button',{name:'Log in',exact:true}).click();
  await page.waitForURL(new URL('/',app).href);
  await page.locator('.app-shell').getByRole('heading',{name:'Find your next game.'}).waitFor();
}

try {
  const offline = await browser.newContext({viewport:{width:320,height:700},hasTouch:true});
  const device = await offline.newPage();
  await device.goto(new URL('/tournaments',app).href);
  await device.getByRole('button',{name:'Create a local bracket'}).click();
  await device.getByRole('heading',{name:'Create a bracket'}).waitFor();
  await offline.setOffline(true);
  await device.getByText('You’re offline. Brackets saved on this device still work.',{exact:true}).waitFor();
  await device.getByLabel('Entrant type').selectOption('Teams');
  const names = ['Blue Aces','Baseline','Side Spin','Drop Shots'];
  for (const [index,name] of names.entries()) await device.getByLabel('Team ' + (index+1),{exact:true}).fill(name);
  await device.getByRole('button',{name:'Generate bracket'}).click();
  const firstMatch = device.getByRole('button',{name:'Record result'}).first();
  await firstMatch.click();
  await device.getByLabel('Winner',{exact:true}).selectOption({index:1});
  await device.getByLabel('Score (optional)').fill('6–2');
  await device.getByRole('button',{name:'Save result'}).click();
  await device.getByText('6–2',{exact:true}).waitFor();
  assert.ok(await device.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await device.screenshot({path:output+'/on-device-320.png',fullPage:true});
  await offline.setOffline(false);
  await device.reload();
  await device.getByRole('button',{name:/Team knockout/}).click();
  await device.getByText('6–2',{exact:true}).waitFor();
  await offline.close();

  const [host, player] = await Promise.all([account(),account()]);
  const hostContext = await browser.newContext({viewport:{width:390,height:800},hasTouch:true});
  const playerContext = await browser.newContext({viewport:{width:430,height:800},hasTouch:true});
  const hostPage = await hostContext.newPage();
  const playerPage = await playerContext.newPage();
  const pageErrors = [];
  hostPage.on('pageerror', error => pageErrors.push(error.message));
  await Promise.all([login(hostPage,host),login(playerPage,player)]);
  await hostPage.getByRole('link',{name:'Tournaments',exact:true}).click();
  const hostLink = hostPage.getByRole('link',{name:'Host on Huddl'});
  assert.equal(await hostLink.getAttribute('href'),'/?create=tournament');
  await hostLink.click();
  const form = hostPage.getByRole('dialog',{name:'Create event'});
  try { await form.waitFor({timeout:8000}); }
  catch (error) {
    console.error('Host destination',new URL(hostPage.url()).pathname,new URL(hostPage.url()).search,
      'headings',await hostPage.getByRole('heading').allTextContents(),'page errors',pageErrors);
    throw error;
  }
  assert.equal(await form.getByRole('switch',{name:'Tournament'}).getAttribute('aria-checked'),'true');
  const title = 'Tennis Cup ' + randomUUID().slice(0,8);
  await form.getByLabel('Title',{exact:true}).fill(title);
  await form.getByRole('button',{name:/Football.*Choose the sport/}).click();
  await form.getByRole('button',{name:'Tennis',exact:true}).click();
  await form.getByRole('button',{name:'Set date'}).click();
  await form.getByRole('button',{name:'Next month'}).click();
  await form.locator('.calendar-grid').getByRole('button',{name:'1',exact:true}).click();
  await form.getByRole('button',{name:'Set time'}).click();
  await form.getByRole('button',{name:/^Done/}).click();
  await form.getByLabel('Players',{exact:true}).fill('4');
  await form.getByLabel('Location',{exact:true}).fill('Riverside Courts');
  await form.getByRole('button',{name:'Publish tournament'}).click();
  await hostPage.getByRole('heading',{name:title,exact:true}).waitFor();
  await hostPage.getByText('Waiting for the draw',{exact:true}).waitFor();
  const hostPlays = hostPage.getByRole('switch',{name:'I’m playing'});
  await hostPlays.click();
  await hostPage.locator('[role="switch"][aria-checked="false"]').waitFor();
  await hostPlays.click();
  await hostPage.locator('[role="switch"][aria-checked="true"]').waitFor();

  await playerPage.reload();
  await playerPage.getByRole('button',{name:'Open '+title,exact:true}).click();
  await playerPage.getByRole('button',{name:'Join game',exact:true}).click();
  await playerPage.getByRole('link',{name:'View tournament bracket'}).click();
  await playerPage.getByText('Waiting for the draw',{exact:true}).waitFor();
  await hostPage.getByRole('button',{name:'Start tournament'}).click();
  await playerPage.getByText('Your next match',{exact:true}).waitFor({timeout:12000});
  assert.equal(await playerPage.getByRole('button',{name:'Record result'}).count(),0);
  await playerPage.screenshot({path:output+'/joined-430.png',fullPage:true});
  await playerPage.getByRole('link',{name:'Back to tournaments'}).click();
  await playerPage.getByRole('link',{name:new RegExp(title)}).waitFor();
  console.log('Device-only offline scoring and reload, hosted publishing, public joining, and automatic player bracket passed.');
} finally {
  await browser.close();
  if (accounts.length) {
    const {error} = await admin.from('events').delete().in('host_id',accounts);
    assert.ifError(error);
  }
  const cleanup = await Promise.all(accounts.map(id => admin.auth.admin.deleteUser(id)));
  for (const result of cleanup) assert.ifError(result.error);
}
