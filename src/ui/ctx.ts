import type { Town } from '../core/town';
import type { MallView } from './mall';
import type { WindowManager } from './wm';

export interface App {
  town: Town;
  wm: WindowManager;
  mall: MallView;
  evalData: any | null;
  trainLog: any | null;
  toast: (msg: string, kind?: 'ok' | 'bad' | 'info') => void;
}
