import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import {
  checkPreview,
  previewFictional,
  previewInput,
  sample,
} from '../skills/figgo-routing/scripts/preview.mjs';
import { quoteFictional } from '../skills/figgo-routing/scripts/quote.mjs';

const result = JSON.parse(readFileSync(new URL('../examples/result.json', import.meta.url)));
test('The same skill and example are discoverable from both project directories', () => {
  for (const folder of ['.agents', '.claude']) {
    for (const file of [
      'SKILL.md',
      'scripts/preview.mjs',
      'scripts/plan.json',
      'scripts/quote.mjs',
      'scripts/agent-start.mjs',
    ])
      assert.equal(
        readFileSync(folder + '/skills/figgo-routing/' + file, 'utf8'),
        readFileSync('skills/figgo-routing/' + file, 'utf8'),
      );
  }
});
test('The keyless MCP request drops all IDs and contains only the sample geometry and split', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url, { body, headers, redirect }) => {
    assert.equal(url, 'https://routing.figgoapp.com/mcp');
    assert.equal(redirect, 'error');
    assert.equal(new Headers(headers).has('authorization'), false);
    const { params } = JSON.parse(body);
    assert.equal(params.name, 'preview_routes');
    assert.equal(params.arguments.firstPercent, 60);
    assert.equal(params.arguments.stops.length, 5);
    assert.equal(JSON.stringify(params.arguments).includes('"id"'), false);
    return Response.json({ result: { structuredContent: result } });
  });
  assert.deepEqual(
    (await previewFictional()).routes.map((r) => r.orders),
    [3, 2],
  );
});
test('Reject extra fields, unsupported constraints, invalid percentages and invalid coordinates locally', () => {
  for (const change of [
    (p) => (p.orders[0].address = 'private'),
    (p) => (p.orders[0].window = [30, 60]),
    (p) => (p.drivers[0].max = 4),
    (p) => (p.drivers[0].percent = 40),
    (p) => (p.orders[0].delivery.lat = 120),
    (p) => (p.orders[0].delivery.extra = true),
    (p) => (p.orders = Array(11).fill(p.orders[0])),
  ]) {
    const p = structuredClone(sample);
    change(p);
    assert.throws(() => previewInput(p));
  }
});
test('Reject missing, duplicate and out-of-order deliveries', () => {
  for (const change of [
    (r) => r.routes[0].visits.reverse(),
    (r) => r.routes[1].visits.pop(),
    (r) => (r.routes[1].visits[0].order = '2'),
    (r) => r.routes[0].visits.shift(),
  ]) {
    const r = structuredClone(result);
    change(r);
    assert.throws(() => checkPreview(previewInput(sample), r));
  }
});
test('The quote client always asks for a free estimate and stops on an unexpected response or quota', async (t) => {
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    calls++;
    assert.equal(url, 'https://routing.figgoapp.com/api/routing/v1/optimize');
    assert.equal(init.redirect, 'error');
    assert.equal(init.headers['X-Figgo-Mode'], 'quote');
    assert.equal(init.headers['Idempotency-Key'], 'example');
    assert(!('X-Figgo-Top-Up' in init.headers));
    if (calls === 1)
      return Response.json({ debited: 0, quote: { feasible: true, action: 'run', paid: 0 } });
    if (calls === 2) return Response.json({ debited: 5 });
    return Response.json({}, { status: 402 });
  });
  const quote = () => quoteFictional(sample, 'example', 'test-only');
  assert.equal((await quote()).debited, 0);
  await assert.rejects(quote, /Unconfirmed/);
  await assert.rejects(quote, /owner/);
  await assert.rejects(
    () => quoteFictional({ ...sample, live: {} }, 'example', 'test-only'),
    /standard batch/,
  );
  assert.equal(calls, 3);
});

test('The two published splits cover all five orders and compare the longest route', () => {
  const rows = JSON.parse(readFileSync(new URL('../examples/comparison.json', import.meta.url)));
  assert.deepEqual(
    rows.map((row) => row.split),
    ['60/40', '40/60'],
  );
  for (const { split, drivers, longestKm, totalKm } of rows) {
    assert.deepEqual(
      drivers.map((d) => d.orders),
      split.split('/').map((n) => Number(n) / 20),
    );
    const routes = drivers.map(({ stops, ...route }, index) => ({
      ...route,
      driver: String(index + 1),
      visits: stops.map((stop) => {
        const [kind, order] = stop.split(' ');
        return { kind, order };
      }),
    }));
    checkPreview(previewInput(sample), { model: result.model, routes });
    assert.equal(longestKm, Math.max(...drivers.map((d) => d.distanceKm)));
    assert.equal(totalKm, Number(drivers.reduce((km, d) => km + d.distanceKm, 0).toFixed(3)));
    assert.equal(totalKm, result.distanceKm);
  }
  assert.deepEqual(
    rows.map((row) => row.longestKm),
    [3.336, 2.224],
  );
});

test('An agent can import the clients from a Node stdin script without running either CLI', () => {
  const output = execFileSync(process.execPath, ['--input-type=module', '-'], {
    input: `
      globalThis.fetch = () => { throw new Error('Unexpected request on import') };
      const {sample} = await import('./skills/figgo-routing/scripts/preview.mjs');
      await import('./skills/figgo-routing/scripts/agent-start.mjs');
      const {quoteFictional} = await import('./skills/figgo-routing/scripts/quote.mjs');
      console.log(sample.orders.length, typeof quoteFictional);
    `,
    encoding: 'utf8',
    env: {},
  });
  assert.equal(output.trim(), '5 function');
});
