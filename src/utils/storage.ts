export function getStored<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(`sc_${key}`);
    if (raw === null) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function setStored<T>(key: string, value: T): void {
  try {
    localStorage.setItem(`sc_${key}`, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

export function formatTelHref(phone: string): string {
  const cleaned = String(phone || '').replace(/[^\d+]/g, '');
  return cleaned ? `tel:${cleaned}` : 'tel:';
}

export function formatSmsHref(phone: string): string {
  const cleaned = String(phone || '').replace(/[^\d+]/g, '');
  return cleaned ? `sms:${cleaned}` : 'sms:';
}
