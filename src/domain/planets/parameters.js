const YEAR_DAYS = 365.25;
const MSUN = 1.98847e30;
const AU = 149597870700;
const SIGMA = 5.670374419e-8;
const G = 6.6743e-11;
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const clone = (x) => JSON.parse(JSON.stringify(x));
function finite(v, label, min, max) {
  const n = Number(v);
  if (v === null || v === '' || typeof v === 'boolean' || !Number.isFinite(n) || n < min || n > max)
    throw new Error(`${label}: informe um valor entre ${min} e ${max}.`);
  return n;
}

export { clamp, YEAR_DAYS, finite, MSUN, AU, SIGMA, clone, G };
