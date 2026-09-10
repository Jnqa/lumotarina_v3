const iconv = require('iconv-lite');

function repairMojibake(value) {
  if (typeof value !== 'string' || !/[РС][^\s]/.test(value)) return value;
  const repaired = iconv.decode(iconv.encode(value, 'win1251'), 'utf8');
  if (repaired.includes('\uFFFD')) return value;
  const before = (value.match(/[РС][^\s]/g) || []).length;
  const after = (repaired.match(/[РС][^\s]/g) || []).length;
  return repaired.length > 0 && after < before ? repaired : value;
}

function utf8Buffer(value) {
  return Buffer.from(String(value), 'utf8');
}

module.exports = { repairMojibake, utf8Buffer };
