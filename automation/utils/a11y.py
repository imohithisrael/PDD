"""A small accessibility checker run inside the page. It covers the problems that can be detected
reliably from the DOM: unlabelled form fields, nameless buttons and links, images without text
alternatives, missing language, heading structure, duplicate ids and positive tabindex."""

CHECK_JS = r"""
const issues = [];
const visible = (el) => !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length) && getComputedStyle(el).visibility !== 'hidden';
const name = (el) => {
  const lbl = el.getAttribute('aria-label') || el.getAttribute('title') || '';
  const by = (el.getAttribute('aria-labelledby') || '').split(' ').map((id) => document.getElementById(id)?.textContent || '').join(' ');
  const forLabel = el.id ? [...document.querySelectorAll(`label[for="${CSS.escape(el.id)}"]`)].map((l) => l.textContent).join(' ') : '';
  const wrap = el.closest('label')?.textContent || '';
  return (lbl + by + forLabel + wrap + (el.textContent || '') + (el.alt || '') + (el.value && el.type === 'submit' ? el.value : '')).trim();
};
if (!document.documentElement.lang) issues.push('html element has no lang');
for (const el of document.querySelectorAll('input:not([type=hidden]), select, textarea')) {
  if (!visible(el)) continue;
  const lbl = (el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || (el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)) || el.closest('label'));
  if (!lbl) issues.push(`unlabelled ${el.tagName.toLowerCase()} ${el.id || el.name || el.type}`);
}
for (const el of document.querySelectorAll('button, [role=button], a[href]')) {
  if (visible(el) && !name(el)) issues.push(`${el.tagName.toLowerCase()} without an accessible name: ${el.outerHTML.slice(0, 80)}`);
}
for (const img of document.querySelectorAll('img')) {
  if (!img.hasAttribute('alt')) issues.push(`img without alt: ${img.src.slice(-40)}`);
}
for (const svg of document.querySelectorAll('svg')) {
  if (svg.closest('[aria-hidden=true]') || svg.getAttribute('aria-hidden') === 'true' || svg.getAttribute('role') === 'img' || svg.closest('.recharts-wrapper') || svg.querySelector('title')) continue;
  issues.push('svg is neither hidden nor labelled');
}
const h1 = [...document.querySelectorAll('h1')].filter(visible);
if (h1.length !== 1) issues.push(`expected one visible h1, found ${h1.length}`);
const ids = {};
for (const el of document.querySelectorAll('[id]')) ids[el.id] = (ids[el.id] || 0) + 1;
for (const [id, n] of Object.entries(ids)) if (n > 1) issues.push(`duplicate id ${id}`);
for (const el of document.querySelectorAll('[tabindex]')) if (+el.getAttribute('tabindex') > 0) issues.push('positive tabindex');
if (!document.querySelector('main')) issues.push('no main landmark');
return issues;
"""


def audit(driver) -> list[str]:
    return driver.execute_script(CHECK_JS)
