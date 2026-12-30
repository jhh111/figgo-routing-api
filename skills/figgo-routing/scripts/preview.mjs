// Node 22+. This public preview sends only numeric arguments to Figgo.
import { readFileSync, realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

export const sample = JSON.parse(readFileSync(new URL('./plan.json', import.meta.url)));
function point(value) {
  assert(
    Object.keys(value).every((k) => k === 'lat' || k === 'lng'),
    'Use only lat and lng',
  );
  const { lat, lng } = value;
  assert(Number.isFinite(lat) && Math.abs(lat) <= 90, 'Check latitude');
  assert(Number.isFinite(lng) && Math.abs(lng) <= 180, 'Check longitude');
  return { lat, lng };
}

export function previewInput(plan) {
  const { drivers, orders } = plan;
  function fields(value, allowed) {
    assert(
      Object.keys(value).every((k) => allowed.includes(k)),
      'Unsupported preview fields. Use the full API for constraints.',
    );
  }
  fields(plan, ['drivers', 'orders']);
  for (const d of drivers) fields(d, ['id', 'start', 'percent']);
  for (const o of orders) fields(o, ['id', 'delivery', 'pickup']);
  assert(drivers.length >= 1 && drivers.length <= 2, 'Use one or two drivers');
  assert(orders.length >= 1 && orders.length <= 10, 'Use 1–10 fictional orders');
  const depots = drivers.map((d) => point(d.start));
  const stops = orders.map((o) => ({
    ...(o.pickup ? { pickup: point(o.pickup) } : {}),
    delivery: point(o.delivery),
  }));
  if (!drivers.some((d) => d.percent !== undefined)) return { depots, stops };
  assert(
    drivers.length === 2 &&
      drivers.every((d) => Number.isInteger(d.percent) && d.percent >= 0 && d.percent <= 100) &&
      drivers[0].percent + drivers[1].percent === 100,
    'Use two whole-number percentages totaling 100',
  );
  return { depots, stops, firstPercent: drivers[0].percent };
}

// MCP numbers orders from 1. A pickup and its delivery belong to the same driver.
export function checkPreview(input, output) {
  assert(output?.model === 'straight-line-v1' && output.routes.length === input.depots.length);
  const picked = new Map();
  const delivered = new Set();
  for (const route of output.routes) {
    let count = 0;
    for (const { order, kind } of route.visits) {
      const stop = input.stops[Number(order) - 1];
      assert(stop && !delivered.has(order), 'Unexpected or duplicate visit');
      if (kind === 'pickup') {
        assert(stop.pickup && !picked.has(order), 'Unexpected pickup');
        picked.set(order, route.driver);
      } else {
        assert.equal(kind, 'delivery');
        if (stop.pickup) assert.equal(picked.get(order), route.driver, 'Check pickup precedence');
        delivered.add(order);
        count++;
      }
    }
    assert.equal(count, route.orders);
  }
  assert.equal(delivered.size, input.stops.length, 'Missing delivery');
  return output;
}

export async function previewFictional(plan = sample) {
  const input = previewInput(plan);
  const response = await fetch('https://routing.figgoapp.com/mcp', {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name: 'preview_routes', arguments: input },
    }),
  });
  if (!response.ok)
    throw new Error(
      'Figgo preview HTTP ' +
        response.status +
        (response.status === 429
          ? ' (retry after ' + response.headers.get('retry-after') + ' seconds)'
          : ''),
    );
  const { result } = await response.json();
  if (!result || result.isError) throw new Error('Check the fictional input');
  return checkPreview(input, result.structuredContent);
}

if (
  process.argv[1] &&
  process.argv[1] !== '-' &&
  import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href
) {
  const output = await previewFictional();
  assert.deepEqual(
    output.routes.map((r) => r.orders),
    [3, 2],
  );
  console.log(JSON.stringify(output, null, 2));
}
