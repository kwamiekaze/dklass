/**
 * The link a student or parent opens to review one schedule proposal. It always points at the live site (even when an
 * admin copies it from a preview), opens that proposal directly, and survives a login on the way (the login page sends
 * them back here).
 */
const LIVE = 'https://drivingklass.com';

export function proposalLink(proposalId: string): string {
  const host = typeof window !== 'undefined' ? window.location.host : '';
  const base = /(^|\.)drivingklass\.com$/i.test(host) ? window.location.origin : LIVE;
  return `${base}/student/proposals?focus=${encodeURIComponent(proposalId)}`;
}

/** A short, friendly text to send with the link. */
export function proposalText(firstName: string | null | undefined, link: string): string {
  const hi = firstName?.trim() ? `Hi ${firstName.trim()}, ` : 'Hi, ';
  return `${hi}your DrivingKlass lesson schedule is ready to review. Open it here to accept or request changes: ${link}`;
}

/** Copy text, with a fallback for older phones and non secure pages. */
export async function copyText(text: string): Promise<boolean> {
  try { if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); return true; } } catch { /* fall through */ }
  try {
    const ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy'); document.body.removeChild(ta); return ok;
  } catch { return false; }
}
