import { MILLISECONDS_PER_DAY } from '../../core/physics/units.js';
// New scenarios start on today’s calendar date; old files without an epoch retain J2000.
const SIMULATION_EPOCH_MS = Date.UTC(2000, 0, 1, 12);
const simulationDateFormatter = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'UTC',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});
const simulationClockFormatter = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'UTC',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});
export function formatSimulationDate(days, epoch) {
  const origin = epoch ? Date.parse(epoch) : SIMULATION_EPOCH_MS;
  const date = new Date(origin + days * MILLISECONDS_PER_DAY);
  if (!Number.isFinite(date.getTime())) {
    // Gregorian dates repeat every 400 years (146097 days), beyond Date's range.
    const cycles = Math.floor(days / 146097);
    const within = new Date(origin + (days - cycles * 146097) * MILLISECONDS_PER_DAY);
    const year = within.getUTCFullYear() + cycles * 400;
    const month = String(within.getUTCMonth() + 1).padStart(2, '0');
    const day = String(within.getUTCDate()).padStart(2, '0');
    return {
      date: `${day}/${month}/${year}`,
      clock: simulationClockFormatter.format(within) + ' UTC aprox.',
      iso: `+${String(year).padStart(6, '0')}-${month}-${day}T${within.toISOString().slice(11)}`,
    };
  }
  return {
    date: simulationDateFormatter.format(date),
    clock: simulationClockFormatter.format(date) + ' UTC aprox.',
    iso: date.toISOString(),
  };
}
