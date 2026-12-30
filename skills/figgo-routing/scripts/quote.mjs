// Server only. This example never executes a debit, even with a key that can spend credits.
import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';
import { sample } from './preview.mjs';

export async function quoteFictional(plan, requestId, key = process.env.FIGGO_KEY) {
  if (!key || /[\r\n]/.test(key)) throw Error('Configure FIGGO_KEY privately on the server.');
  if (!/^[a-zA-Z0-9_.:-]{1,96}$/.test(requestId ?? '') || plan.live)
    throw Error('Use a standard batch and an opaque request ID.');
  const response = await fetch('https://routing.figgoapp.com/api/routing/v1/optimize', {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(30000),
    headers: {
      Authorization: 'Bearer ' + key,
      'Content-Type': 'application/json',
      'Idempotency-Key': requestId,
      'X-Figgo-Mode': 'quote',
    },
    body: JSON.stringify(plan),
  });
  if (!response.ok) {
    if (response.status === 402)
      throw Error('Stop and ask the owner to review the free allowance.');
    if (response.status === 429)
      throw Error(
        'Retry the same request after ' + response.headers.get('retry-after') + ' seconds.',
      );
    throw Error('Quote failed with HTTP ' + response.status);
  }
  const { debited, quote } = await response.json();
  if (debited !== 0 || typeof quote?.feasible !== 'boolean' || typeof quote.action !== 'string')
    throw Error('Unconfirmed quote. Stop before execution.');
  return {
    requestId,
    debited,
    feasible: quote.feasible,
    action: quote.action,
    required: quote.required,
    paid: quote.paid,
    free: quote.free,
    shortfall: quote.shortfall,
  };
}

if (
  process.argv[1] &&
  process.argv[1] !== '-' &&
  import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href
) {
  console.log(await quoteFictional(sample, randomUUID()));
}
