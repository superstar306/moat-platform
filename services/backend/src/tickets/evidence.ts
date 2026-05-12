import { Incident } from './types';

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The "empty canvas" evidence image: log lines rendered onto an SVG, attached to the ticket. */
export function renderEvidenceSvg(incident: Incident, maxLines = 24): string {
  const lines = [`${incident.severity.toUpperCase()}  ${incident.service}/${incident.node}`, incident.message, '', ...incident.logs]
    .slice(0, maxLines)
    .map((l) => (l.length > 140 ? `${l.slice(0, 137)}...` : l));
  const height = 28 + lines.length * 18;
  const text = lines
    .map((l, i) => `<text x="12" y="${24 + i * 18}" font-family="monospace" font-size="12" fill="${i === 0 ? '#f87171' : '#e5e7eb'}">${esc(l)}</text>`)
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="${height}"><rect width="100%" height="100%" fill="#111827"/>${text}</svg>`;
}

/** Plain-text evidence used inside the ticket description. */
export function renderEvidenceText(incident: Incident): string {
  return [
    `Monitor: ${incident.monitor}`,
    `Service/node: ${incident.service}/${incident.node}`,
    `Severity: ${incident.severity}`,
    `Occurred: ${incident.occurredAt}`,
    `Message: ${incident.message}`,
    '',
    'Logs:',
    ...incident.logs.slice(0, 30).map((l) => `  ${l}`),
  ].join('\n');
}
