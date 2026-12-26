// Steps for linking a browser, shared by the scenarios.
import { cfg, HS, ID, http } from '../../shared/client.ts';
import { browser, native, until, type Person } from '../../shared/setup.ts';

export type Tab = Awaited<ReturnType<typeof tab>>;
export async function tab(context?: any) {
  context ??= await browser.newContext();
  const page = await context.newPage(), problems: string[] = [];
  page.on('pageerror', (e: Error) => problems.push(e.message));
  page.on('console', (m: any) => { if (/Content.Security.Policy/i.test(m.text())) problems.push(m.text()); });
  await page.goto('http://localhost:9999/'); await page.waitForFunction('window.app');
  const call = (f: string, ...a: any[]): Promise<any> => page.evaluate(([f, a]: any) => (window as any).app[f](...a), [f, a]);
  const reach = async (step: string, ms = 30_000) => {
    const end = Date.now() + ms;
    for (;;) { const s = await call('state'); if (s.step === step) return s; if (s.step === 'failed' || Date.now() > end) throw new Error(`browser is at "${s.step}" (${s.error}), wanted "${step}"`); await new Promise((r) => setTimeout(r, 50)); }
  };
  return { page, context, call, reach, problems };
}
export const service = (method: string, path: string, p: Person, body?: unknown) => http(method, ID + '/v1/links' + path, body, p.token);
export const show = async (t: Tab, server = HS) => { await t.call('link', { server, clientId: cfg.ids.web }); return (await t.reach('showing')).qr as string; };

// Phone scans the code; the person types the phone's two digits into the browser. Returns the approval address.
export async function scan(t: Tab, name: string, qr: string) {
  const { check } = await native('link_scan', { name, qr });
  await t.reach('check');
  if (!(await t.call('enterCheck', check))) throw new Error('check code did not match');
  return { check, uri: (await native('link_address', { name })).uri as string };
}
// Opens an address in a fresh phone browser and reports where it ends up and whether anything had to be tapped.
export async function visit(url: string, context?: any) {
  const c = context ?? await browser.newContext(), page = await c.newPage(), shown: string[] = [];
  page.on('framenavigated', (f: any) => { if (f === page.mainFrame()) shown.push(new URL(f.url()).pathname.replace(/[0-9A-Z]{26}/, '<id>')); });
  await page.goto(url).catch(() => {});
  let text = '';
  for (let i = 0; i < 30; i++) { await page.waitForTimeout(100); text = await page.locator('body').innerText().catch(() => ''); if (/access granted|device linked|granted/i.test(text) || /"error"/.test(text)) break; }
  const result = { granted: await page.locator('.icon.success').count().catch(() => 0) > 0, waiting: await page.locator('#confirm_device').count().catch(() => 0) > 0, text: text.replace(/\s+/g, ' ').slice(0, 160), shown };
  await page.close(); if (!context) await c.close();
  return result;
}
export async function link(t: Tab, name: string, p: Person) {
  const started = Date.now(), qr = await show(t), { check, uri } = await scan(t, name, qr);
  const a = await service('POST', '/approve', p, { uri });
  if (a.status !== 200) { await native('link_finish', { name, approve: false }).catch(() => {}); throw new Error('approve: ' + a.text); }
  const v = await visit(a.json.url);
  if (!v.granted) throw new Error('not granted: ' + JSON.stringify(v));
  await native('link_finish', { name, approve: true });
  await t.reach('linked');
  await service('POST', '/complete', p);
  return { qr, check, uri, url: a.json.url as string, visit: v, ms: Date.now() - started };
}
export { until };
