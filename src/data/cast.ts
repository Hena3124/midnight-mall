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
    palette: { body: '#9fd0f0', accent: '#f5de7a', trim: '#5f9bd0' },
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
    palette: { body: '#b9e07a', accent: '#f2c6dc', trim: '#7fae3c' },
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
    palette: { body: '#cdbdf0', accent: '#8fd3ee', trim: '#8e7ccf' },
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
    palette: { body: '#f6d9a0', accent: '#f2c6dc', trim: '#d9a85a' },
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
    palette: { body: '#f2a9b8', accent: '#f6f1e6', trim: '#c9667c' },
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
    palette: { body: '#f2c6dc', accent: '#cdbdf0', trim: '#d98fb3' },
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
    palette: { body: '#f5de7a', accent: '#f2c6dc', trim: '#d9b83c' },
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
    palette: { body: '#f7cfe0', accent: '#8e9cf0', trim: '#d98fb3' },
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
    palette: { body: '#d3d6e0', accent: '#f5de7a', trim: '#8f94a8' },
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
    palette: { body: '#a9dca0', accent: '#8e9cf0', trim: '#5aa05a' },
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
