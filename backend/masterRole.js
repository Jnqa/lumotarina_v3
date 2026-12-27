function hasRole(raw, userId) {
  if (userId == null || String(userId) === '') return false;
  if (!raw) return false;
  let ids;
  try {
    ids = JSON.parse(raw);
  } catch {
    ids = raw.split(',').map(value => value.trim()).filter(Boolean);
  }
  if (!Array.isArray(ids)) ids = [ids];
  return ids.some(value => ['string', 'number'].includes(typeof value) && String(value) === String(userId));
}

const isMaster = id => hasRole(process.env.MASTERS || process.env.MASTERS_LIST, id);
const isAdmin = id => hasRole(process.env.ADMINS || process.env.ADMINS_LIST, id);

module.exports = { isMaster, isAdmin };
