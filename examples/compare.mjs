// Node 22+. Run both splits against the public MCP server using only the fictional fixture.
import { previewFictional, sample } from '../skills/figgo-routing/scripts/preview.mjs';

const rows = [];
for (const share of [60, 40]) {
  const plan = structuredClone(sample);
  plan.drivers[0].percent = share;
  plan.drivers[1].percent = 100 - share;
  const { routes, distanceKm } = await previewFictional(plan);
  rows.push({
    split: plan.drivers.map((d) => d.percent).join('/'),
    drivers: routes.map(({ orders, distanceKm, visits }) => ({
      orders,
      distanceKm,
      stops: visits.map((v) => v.kind + ' ' + v.order),
    })),
    longestKm: Math.max(...routes.map((route) => route.distanceKm)),
    totalKm: distanceKm,
  });
}
console.log(JSON.stringify(rows, null, 2));
