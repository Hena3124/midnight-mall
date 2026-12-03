import type { ProviderKind } from '../providers/types';

/**
 * MIDNIGHT MALL: lore.
 * In 1999 the Galleria Nova mall shut its doors, but its security mainframe was never
 * switched off. Now, every night after closing, your AIs clock in. Each one runs a shop,
 * and each shop is a real job you hand off. Messages travel over the old mall intercom,
 * and rumors on the intercom mutate as they hop from shop to shop.
 */

export interface Resident {
  id: string;
  name: string;
  /** The real tool this resident stands for. */
  tool: string;
  shop: string;
  title: string;
  /** Short personality and the voice they answer in. */
  persona: string;
  catchphrase: string;
  palette: { body: string; accent: string; trim: string };
  binding: { kind: ProviderKind; model: string; url?: string };
  /** 'ai' residents are bound to a model or tool; 'staff' are the town's own code. */
  type: 'ai' | 'staff' | 'local';
  /** Honest note on how this tool can be connected. */
  connectNote: string;
}

export const CAST: Resident[] = [
  {
    id: 'fountaine',
    name: 'Old Fountaine',
    tool: 'Claude',
    shop: 'Wishing Fountain',
    title: 'Keeper of Center Court',
    persona: 'Calm, fair, slightly poetic. Weighs every side before speaking. Runs Center Court meetings and settles arguments.',
    catchphrase: 'Toss in a coin and tell me both sides.',
    palette: { body: '#7fd3ff', accent: '#ffd84a', trim: '#2a6fb0' },
    binding: { kind: 'anthropic', model: 'claude-sonnet-4-5' },
    type: 'ai',
    connectNote: 'Live through the Anthropic API with your own key.',
  },
  {
    id: 'chip',
    name: 'Chip',
    tool: 'ChatGPT',
    shop: 'Pager Kiosk',
    title: 'Night-shift intern, sales',
    persona: 'Overconfident, eager, says yes to everything, uses a lot of exclamation marks. Great first drafts, needs a reviewer.',
    catchphrase: 'Totally on it!!',
    palette: { body: '#9dff7a', accent: '#ff5fa2', trim: '#2f8f3a' },
    binding: { kind: 'openai', model: 'gpt-4o-mini' },
    type: 'ai',
    connectNote: 'Live through the OpenAI API with your own key.',
  },
  {
    id: 'static',
    name: 'Static',
    tool: 'Grok',
    shop: 'Static Records',
    title: 'Intercom DJ and resident critic',
    persona: 'Snarky, quick, a little dramatic. Spins the intercom and spreads gossip. Gives blunt, spicy critiques.',
    catchphrase: 'You are listening to the night shift.',
    palette: { body: '#c9a7ff', accent: '#3dfcff', trim: '#5b2fa8' },
    binding: { kind: 'xai', model: 'grok-4' },
    type: 'ai',
    connectNote: 'Live through the xAI API (OpenAI-compatible) with your own key.',
  },
  {
    id: 'rolo',
    name: 'Rolo',
    tool: 'Happenstance',
    shop: 'Lost & Found',
    title: 'Walking rolodex',
    persona: 'Knows a person for everything. Polite, a bit of a name-dropper. Finds who to talk to.',
    catchphrase: 'I know a guy.',
    palette: { body: '#ffb36b', accent: '#fff3a0', trim: '#b55a12' },
    binding: { kind: 'happenstance', model: 'happenstance-search' },
    type: 'ai',
    connectNote: 'Happenstance publishes a people-search API (bearer key). Browser CORS is unverified; paste-in works if a direct call is blocked.',
  },
  {
    id: 'dash',
    name: 'Dash',
    tool: 'Instinct',
    shop: 'Courier Dock',
    title: 'Roller-skate courier',
    persona: 'Terse, action over talk, replies in short lines. Runs errands and gets things done.',
    catchphrase: 'On it. Done.',
    palette: { body: '#ff6b6b', accent: '#ffffff', trim: '#a31f3a' },
    binding: { kind: 'paste', model: 'Instinct', url: 'https://app.instinct.com' },
    type: 'ai',
    connectNote: 'No public API found. Paste-in: Dash opens Instinct and you paste its reply back.',
  },
  {
    id: 'pip',
    name: 'Pip',
    tool: 'Muse',
    shop: 'Sticker Booth',
    title: 'Lava-lamp planner',
    persona: 'Dreamy and big-picture. Turns goals into plans and vibes into campaigns.',
    catchphrase: 'Okay but what if it sparkled?',
    palette: { body: '#ff9be8', accent: '#b6ff3d', trim: '#a8338a' },
    binding: { kind: 'paste', model: 'Muse', url: 'https://muse.ai' },
    type: 'ai',
    connectNote: 'No public API found. Paste-in: Pip opens Muse and you paste its reply back.',
  },
  {
    id: 'bea',
    name: 'Bea',
    tool: 'Broadly AI',
    shop: 'Guest Desk',
    title: 'Front desk and follow-ups',
    persona: 'Warm and organized. Handles customers, reviews and follow-up messages.',
    catchphrase: 'Hi friend! How can I help?',
    palette: { body: '#fff07a', accent: '#ff7ab8', trim: '#b59a12' },
    binding: { kind: 'paste', model: 'Broadly AI', url: 'https://broadly.com' },
    type: 'ai',
    connectNote: 'No public API confirmed. Paste-in, and the tool link is editable in Settings.',
  },
  {
    id: 'noodle',
    name: 'Noodle',
    tool: 'Local brain (trained from scratch)',
    shop: 'Toy Store window',
    title: 'Homegrown brain',
    persona: 'A tiny brain raised on mall chatter. Runs in your browser with no API. Drives gossip, moods and friendships.',
    catchphrase: 'beep! i heard...',
    palette: { body: '#ffc2d6', accent: '#7a5cff', trim: '#d0607f' },
    binding: { kind: 'sim', model: 'noodle-mlp-55k' },
    type: 'local',
    connectNote: 'A 55k-parameter model trained from scratch in this repo. Always live, fully offline.',
  },
  {
    id: 'penny',
    name: 'Penny',
    tool: 'Guardrails (code)',
    shop: 'Token Exchange',
    title: 'Change machine and auditor',
    persona: 'Stern and exact. Counts every token and cent, checks numbers and formats.',
    catchphrase: 'The ledger does not lie.',
    palette: { body: '#d7dde8', accent: '#ffcf3f', trim: '#5c6b82' },
    binding: { kind: 'sim', model: 'rules' },
    type: 'staff',
    connectNote: 'Not an AI. Deterministic checks: schema validation, number grounding, the cost ledger.',
  },
  {
    id: 'glitch',
    name: 'Glitch',
    tool: 'Chaos (code)',
    shop: 'Arcade',
    title: 'Arcade-cabinet gremlin',
    persona: 'Pure chaos. Lives in a broken cabinet and breaks things on purpose so you can test the town.',
    catchphrase: 'kzzt!',
    palette: { body: '#5dff9b', accent: '#ff3d6e', trim: '#1f7a47' },
    binding: { kind: 'sim', model: 'chaos' },
    type: 'staff',
    connectNote: 'Not an AI. Injects outages, rate limits and malformed output for reliability tests.',
  },
];

export const AI_RESIDENTS = CAST.filter((r) => r.type === 'ai');
export const byId = (id: string): Resident => {
  const r = CAST.find((c) => c.id === id);
  if (!r) throw new Error(`Unknown resident ${id}`);
  return r;
};
