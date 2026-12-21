const STYLE_ID = 'skkuverse-ui-styles';

const STYLESHEET = `
@keyframes sds-dot-pulse {
  0%, 100% { opacity: 0.3; }
  50%      { opacity: 1; }
}
@keyframes sds-skeleton-shimmer {
  0%   { background-position: 200% 0; }
  100% { background-position: -200% 0; }
}
@keyframes sds-spin {
  from { transform: rotate(0deg); }
  to   { transform: rotate(360deg); }
}
input[data-sds-search-field] {
  -webkit-appearance: none;
}
input[data-sds-search-field]::-webkit-search-cancel-button {
  display: none;
}
`;

let injected = false;

export function ensureStylesheet(): void {
  if (injected || typeof document === 'undefined') return;
  if (document.getElementById(STYLE_ID)) {
    injected = true;
    return;
  }
  const el = document.createElement('style');
  el.id = STYLE_ID;
  el.textContent = STYLESHEET;
  document.head.appendChild(el);
  injected = true;
}

export const TRANSITION = {
  rapid: '150ms cubic-bezier(0.33, 1, 0.68, 1)',
  quick: '200ms cubic-bezier(0.33, 1, 0.68, 1)',
} as const;
