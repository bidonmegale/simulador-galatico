const assert = require('node:assert/strict');
const { summarize, compare } = require('./performance-report.cjs');
function report(values) {
  return {
    protocol: 1,
    environment: { cpu: 'A' },
    runs: values.map((frame) =>
      Object.fromEntries(
        ['galaxy', 'moons', 'impact', 'jump'].map((name) => [
          name,
          { bodies: 469, metrics: { frame } },
        ]),
      ),
    ),
  };
}
const baseline = report([9, 10, 10, 11, 50]);
assert.deepEqual(summarize(baseline)['galaxy.frame'], { typical: 10, deviation: 1, limit: 13 });
const candidate = report([10, 10, 12, 14, 16]);
assert.deepEqual(compare(baseline, candidate), { failures: [], warnings: [] });
candidate.runs[2].impact.metrics.frame = 15;
assert.deepEqual(compare(baseline, candidate), { failures: [], warnings: ['impact.frame'] });
candidate.runs[1].impact.metrics.frame = 17;
assert.deepEqual(compare(baseline, candidate), { failures: ['impact.frame'], warnings: [] });
candidate.runs[0].jump.bodies++;
assert.throws(() => compare(baseline, candidate));
candidate.environment.cpu = 'B';
assert.throws(() => compare(baseline, candidate), /Ambientes diferentes/);
