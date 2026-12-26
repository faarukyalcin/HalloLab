import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import { constants } from 'node:fs';

const read = p => readFile(new URL('../' + p, import.meta.url), 'utf8');
const exists = async p => {
  try { await access(new URL('../' + p, import.meta.url), constants.F_OK); return true; }
  catch { return false; }
};

const DEAD_FILES = [
  'startup-intro.mp4',
  'deutschai-intro.mp4',
  'hallolab-logo.png',
  'hallolab-icon.png',
  'hallolab-heritage.css',
  'hallolab-theme.css',
  'intro-motion.css',
  'intro-motion.js',
  'learning-panel.css',
  'maya-aurora.css',
  'maya-reference.css',
  'navigation.css',
  'studio.css'
];

test('brand typos and duplicate Maya titles are fixed', async () => {
  const felkan = (await read('felkan.html')) + '\n' + (await read('maya-live-app.js'));
  const dp = await read('deutschai-personalization.js');
  assert.ok(!felkan.includes('Maya · Maya'));
  assert.ok(!felkan.includes("Maya'sin"));
  assert.ok(!felkan.includes('DİLATÖLYESİ'));
  assert.ok(!dp.includes("Maya'sin"));
  assert.ok(felkan.includes('d.dailyGoal=d.dailyGoal||20;'));
  assert.ok(felkan.includes('Gelişmiş ayarlar'));
});

test('CSS cache-busting and SEO meta tags are configured', async () => {
  const index = await read('index.html');
  const felkan = await read('felkan.html');
  const shellVersion=index.match(/maya-shell\.css\?v=(\d+)/)?.[1];
  assert.ok(shellVersion);
  assert.ok(felkan.includes('maya-shell.css?v='+shellVersion));
  assert.ok(index.includes('property="og:title"'));
  assert.ok(index.includes('name="twitter:card"'));
  assert.match(index, /maya-launch-ui\.css\?v=\d+/);
  assert.match(index, /maya-launch-ui\.js\?v=\d+/);
  assert.match(index, /maya-learning-core\.js\?v=\d+/);
});

test('login screen offers guest demo, forgot-password help, and 3-step skippable onboarding', async () => {
  const auth = await read('deutschai-auth.js');
  assert.ok(auth.includes('da-guest-demo-btn'));
  assert.ok(auth.includes('id="da-forgot-btn"'));
  assert.ok(auth.includes('1 / 3 · HEDEFİN'));
  assert.ok(auth.includes('da-ob-skip'));
  assert.ok(!auth.includes("'/ 9'"));
});

test('unused legacy files are removed and no active file references them', async () => {
  const activeSources = await Promise.all([
    read('index.html'),
    read('felkan.html'),
    read('deutschai-auth.js'),
    read('maya-overview.js'),
    read('maya-launch-ui.js'),
    read('manifest.webmanifest'),
    read('maya-study-app.js'),
    read('maya-study-runtime.js'),
    read('maya-live-app.js'),
    read('maya-auth-base.css'),
    read('maya-auth-profile.css'),
    read('maya-auth-onboarding.css')
  ]);
  const combined = activeSources.join('\n');
  for (const file of DEAD_FILES) {
    assert.equal(await exists(file), false, 'Dead file should be removed: ' + file);
    assert.ok(!combined.includes(file), 'Active file must not reference removed file: ' + file);
  }
});

test('launch UI exposes expected public handlers', async () => {
  const ui = await read('maya-launch-ui.js');
  assert.ok(ui.includes('openGuestDemo'));
  assert.ok(ui.includes('openPasswordHelp'));
  assert.ok(ui.includes('setupHashRouting'));
  assert.ok(ui.includes('maya-fsrs-ratings'));
  assert.ok(ui.includes('/ai/usage'));
  assert.ok(ui.includes('recommendSession'));
});


test('account styles are separated and activated without injecting CSS strings', async () => {
  const auth=await read('deutschai-auth.js'),index=await read('index.html');
  assert.doesNotMatch(auth,/createElement\(['"]style['"]\)/);
  for(const file of ['maya-auth-base.css','maya-auth-profile.css','maya-auth-onboarding.css']){
    assert.match(index,new RegExp(file.replace('.','\\.')+'\\?v=\\d+'));
    assert.ok((await read(file)).length>1000);
  }
  assert.match(index,/id="maya-profile-style"[^>]*media="not all"/);
  assert.match(index,/id="maya-onboarding-style"[^>]*media="not all"/);
  assert.ok(auth.includes("enableAccountSkin('maya-profile-style')"));
  assert.ok(auth.includes("enableAccountSkin('maya-onboarding-style')"));
});
test('privacy notice has a contact, readable preview and matching server version',async()=>{
  const auth=await read('deutschai-auth.js'),backend=await read('backend/src.js');
  assert.match(auth,/Faruk Yalçın/);assert.match(auth,/mailto:faarukyalcin@gmail\.com/);
  const version=auth.match(/mayaPrivacyVersion='([^']+)'/)?.[1];
  assert.ok(version);assert.ok(backend.includes("PRIVACY_NOTICE_VERSION = '"+version+"'"));
  assert.ok(auth.includes('mayaPrivacyNotice(false)'));
  assert.ok(!auth.includes('yasal kimliği ve KVKK başvuru adresi henüz doğrulanmamıştır'));
});
