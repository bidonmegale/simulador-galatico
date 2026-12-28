const assert = require('node:assert/strict');

function median(values) {
  assert.equal(values.length, 5);
  assert(values.every((value) => Number.isFinite(value) && value >= 0));
  return [...values].sort((a, b) => a - b)[2];
}

function summarize(report) {
  const rows = {};
  const shape = ({ metrics, heapMiB, ...counts }) => ({
    ...counts,
    keys: Object.keys(metrics).sort(),
  });
  for (const scenario of ['galaxy', 'moons', 'impact', 'jump']) {
    const samples = report.runs.map((run) => run[scenario]);
    const workload = shape(samples[0]);
    for (const sample of samples) assert.deepEqual(shape(sample), workload);
    for (const key of workload.keys) {
      const values = samples.map((sample) => sample.metrics[key]);
      const typical = median(values);
      const deviation = median(values.map((value) => Math.abs(value - typical)));
      // Absolute floor avoids flagging timer quantization on sub-millisecond operations.
      rows[scenario + '.' + key] = {
        typical,
        deviation,
        limit: typical + Math.max(0.2, 0.2 * typical, 3 * deviation),
      };
    }
  }
  return rows;
}

function compare(reference, candidate) {
  assert.equal(reference.protocol, candidate.protocol);
  assert.deepEqual(reference.environment, candidate.environment, 'Ambientes diferentes');
  const before = summarize(reference);
  const after = summarize(candidate);
  assert.deepEqual(Object.keys(before), Object.keys(after));
  const failures = [];
  const warnings = [];
  for (const [name, baseline] of Object.entries(before)) {
    const scenario = name.split('.')[0];
    for (const field of ['bodies', 'satellites', 'debris'])
      assert.equal(
        reference.runs[0][scenario][field],
        candidate.runs[0][scenario][field],
        'Cargas diferentes',
      );
    if (after[name].typical <= baseline.limit) continue;
    // Worker startup varied enough to shift the median between identical builds.
    // Keep borderline alerts visible but require four slow rounds to fail.
    const metric = name.split('.')[1];
    const slow = candidate.runs.filter((run) => run[scenario].metrics[metric] > baseline.limit);
    if (slow.length >= 4) failures.push(name);
    else warnings.push(name);
  }
  return { failures, warnings };
}
module.exports = { summarize, compare };
