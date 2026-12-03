import type { ResidentMode } from '../core/town';
import { h } from './dom';

const LABEL: Record<ResidentMode, string> = { live: 'LIVE', sim: 'SIM', paste: 'PASTE-IN', local: 'LOCAL BRAIN', code: 'CODE' };
const TIP: Record<ResidentMode, string> = {
  live: 'Calls the real API with your key',
  sim: 'Simulated: scripted demo output, not a real model',
  paste: 'You paste the answer from the tool itself',
  local: 'Runs the model trained from scratch in this repo, in your browser',
  code: 'Deterministic code, not an AI',
};
export const modeBadge = (m: ResidentMode) => h('span', { class: `badge mode-${m}`, title: TIP[m] }, LABEL[m]);
