const COMMON_TYPO_TLDS = new Set([
  'con', 'cmo', 'comm', 'om', 'cm', 'ocm', 'coom', 'coim', 'vom', 'xom',
  'gnail', 'gamil', 'yaho', 'hotmil', 'outloo', 'inm', 'orgn',
]);

export function isValidTextOnly(value) {
  const s = String(value || '').trim();
  if (!s) return false;
  return /^[A-Za-z][A-Za-z\s.'-]*$/.test(s) && !/\d/.test(s);
}

export function isValidCity(value) {
  const s = String(value || '').trim();
  if (!s) return false;
  return /^[A-Za-z][A-Za-z\s.'-]*$/.test(s) && !/\d/.test(s);
}

export function isValidEmail(value) {
  const s = String(value || '').trim().toLowerCase();
  if (!s || s.length > 254 || s.includes('..')) return false;
  if (!/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,24}$/.test(s)) return false;
  const domain = s.split('@')[1] || '';
  const labels = domain.split('.');
  if (labels.some((lbl) => !lbl || lbl.startsWith('-') || lbl.endsWith('-'))) return false;
  const tld = labels[labels.length - 1] || '';
  if (COMMON_TYPO_TLDS.has(tld)) return false;
  return true;
}

export function getEmailValidationError(value) {
  const s = String(value || '').trim().toLowerCase();
  if (!s) return '';
  const tld = s.split('.').pop() || '';
  if (COMMON_TYPO_TLDS.has(tld)) {
    return `Invalid email domain ".${tld}". Did you mean ".com"?`;
  }
  return 'Please enter a valid email address (e.g. name@example.com).';
}
