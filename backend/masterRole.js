function isMaster(userId) {
  if (userId == null || String(userId) === '') return false;
  const raw = process.env.MASTERS || process.env.MASTERS_LIST || '';
  let masters;
  try {
    masters = JSON.parse(raw);
  } catch {
    masters = raw.split(',').map(value => value.trim()).filter(Boolean);
  }
  if (typeof masters === 'string' || typeof masters === 'number') masters = [masters];
  return Array.isArray(masters) && masters.some(value => String(value) === String(userId));
}

module.exports = { isMaster };
