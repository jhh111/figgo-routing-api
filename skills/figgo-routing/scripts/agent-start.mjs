// Node 22+, local development only. Never reads an account key or starts a purchase.
import { homedir } from 'node:os';
import { join } from 'node:path';
import {
  lstatSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  writeFileSync,
  unlinkSync,
} from 'node:fs';
import { pathToFileURL } from 'node:url';

const base = 'https://figgo-routing-sandbox.vercel.app/api/routing/';
const owner = 'Stop and ask the owner to continue at https://routing.figgoapp.com/#account';
const valid = /^fig_sb_\d{10}\.[\w-]{43}\.[\w-]{43}$/;

async function post(path, body, headers = {}) {
  const response = await fetch(base + path, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(30000),
    headers: { 'Content-Type': 'application/json', ...headers },
    body,
  });
  if (response.ok) return response.json();
  if (response.status === 401 || response.status === 402) throw Error(owner);
  if (response.status === 503 || response.status === 404)
    throw Error(
      'Sandbox unavailable. Use the public preview at https://routing.figgoapp.com/developers.html#mcp',
    );
  if (response.status === 429) {
    const error = await response.json().catch(() => null);
    if (error?.error === 'trial_capacity')
      throw Error(
        'New trials are on hold. Use the keyless preview at https://routing.figgoapp.com/developers.html#mcp',
      );
    if (error?.error === 'trial_cooldown')
      throw Error(
        'Trial already issued for this network. Reuse your existing trial or open https://routing.figgoapp.com/developers.html#mcp',
      );
    throw Error(
      'Sandbox busy. Wait ' +
        (Number(response.headers.get('retry-after')) || 60) +
        ' seconds and retry the same plan and ID.',
    );
  }
  throw Error('Sandbox HTTP ' + response.status + '. Check the guide before retrying.');
}

function privatePath(path, directory) {
  const info = lstatSync(path);
  if (
    !(directory ? info.isDirectory() : info.isFile()) ||
    (process.platform !== 'win32' && (info.mode & 0o077 || info.uid !== process.getuid()))
  )
    throw Error('Expected a private local sandbox ' + (directory ? 'directory.' : 'file.'));
}

async function credential() {
  const dir = join(homedir(), '.figgo-routing');
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  privatePath(dir, true);
  const file = join(dir, 'sandbox');
  const lock = file + '.lock';
  writeFileSync(lock, '', { mode: 0o600, flag: 'wx' });
  try {
    try {
      privatePath(file, false);
      const token = readFileSync(file, 'utf8');
      if (!valid.test(token)) throw Error(owner);
      return token;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    const result = await post('account/sandbox', '{"data":"fictional"}');
    if (result.scope !== 'sandbox' || result.data !== 'fictional' || !valid.test(result.token))
      throw Error('No sandbox issued.');
    writeFileSync(file, result.token, { mode: 0o600, flag: 'wx' });
    return result.token;
  } finally {
    unlinkSync(lock);
  }
}

// Validate the outgoing copy before provisioning or uploading. Never forward
// extra CRM columns, notes, names, addresses or credentials from an imported row.
const number = Number.isFinite;
const id = (s) => typeof s === 'string' && /^[\w.:-]{1,80}$/.test(s) && !/fig_(rt|sb)_/i.test(s);
const list = (check) => (items) => Array.isArray(items) && items.every(check);
const fields = (shape) => (value) =>
  value !== null &&
  typeof value === 'object' &&
  !Array.isArray(value) &&
  Object.entries(value).every(([key, item]) => Object.hasOwn(shape, key) && shape[key](item));
const point = fields({ lat: number, lng: number });
const depot = (p) => p === null || point(p);
const interval = (items) => Array.isArray(items) && items.length === 2 && items.every(number);
const safePlan = fields({
  drivers: list(
    fields({
      id,
      start: depot,
      end: depot,
      maxWeightKg: number,
      maxVolumeM3: number,
      maxKm: number,
      territories: list(id),
      breaks: list(interval),
      lockedPrefix: list(id),
      sequence: list(id),
      min: number,
      max: number,
      percent: number,
      shift: interval,
    }),
  ),
  orders: list(
    fields({
      id,
      delivery: point,
      weightKg: number,
      volumeM3: number,
      territory: id,
      priority: number,
      pickup: point,
      driverId: id,
      window: interval,
      serviceMinutes: number,
      state: (s) => ['pending', 'onboard', 'delivery_only', 'returned'].includes(s),
    }),
  ),
  balance: (s) => s === 'equal' || s === 'geographic',
  speedKph: number,
});

export async function planFictional(plan, requestId) {
  const body = JSON.stringify(plan);
  const input = JSON.parse(body);
  if (
    typeof requestId !== 'string' ||
    !/^[\w.:-]{1,96}$/.test(requestId) ||
    /fig_(rt|sb)_/i.test(requestId) ||
    !safePlan(input) ||
    !Array.isArray(input.orders) ||
    !input.orders.length ||
    input.orders.length > 100 ||
    !Array.isArray(input.drivers) ||
    !input.drivers.length ||
    input.drivers.length > 100 ||
    Buffer.byteLength(body) > 128000
  )
    throw Error(
      'Use only supported planning fields, anonymous IDs, fictional coordinates, 1–100 orders and 1–100 drivers. Remove personal data and keys.',
    );
  const token = await credential();
  const run = (mode) =>
    post('v1/optimize', body, {
      Authorization: 'Bearer ' + token,
      'Idempotency-Key': requestId,
      'X-Figgo-Free-Only': '1',
      'X-Figgo-Mode': mode,
    });
  const { debited, quote } = await run('quote');
  if (quote?.action === 'owner_required') throw Error(owner);
  if (
    debited !== 0 ||
    quote?.feasible !== true ||
    quote.paid !== 0 ||
    quote.shortfall !== 0 ||
    !['run', 'replay'].includes(quote.action)
  )
    throw Error('Check the quote or schedule before continuing.');
  const result = await run('strict');
  if (
    result.usage?.scope !== 'sandbox' ||
    result.usage.paid !== 0 ||
    !result.feasible ||
    result.unassigned !== 0 ||
    !Array.isArray(result.routes)
  )
    throw Error('Unable to verify the result.');
  return result;
}

if (
  process.argv[1] &&
  process.argv[1] !== '-' &&
  import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href
) {
  const point = (lat) => ({ lat, lng: -98 });
  const plan = {
    drivers: [
      { id: 'A', percent: 60, start: point(19) },
      { id: 'B', percent: 40, start: point(19.05) },
    ],
    orders: [1, 2, 3, 4, 5].map((i) => ({
      id: String(i),
      delivery: point(19 + i / 100),
      ...(i === 1 ? { pickup: point(19) } : {}),
    })),
  };
  try {
    const { loads, usage, routes } = await planFictional(plan, 'figgo-fictional-5-v1');
    console.log(JSON.stringify({ loads, usage, routes }, null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
