import type { NoodleBrain } from '../brain/model';
import type { Corpus } from '../core/stats';
import type { Town } from '../core/town';
import type { MallView } from './mall';
import type { WindowManager } from './wm';

export interface App {
  town: Town;
  wm: WindowManager;
  mall: MallView;
  evalData: any | null;
  trainLog: any | null;
  /** Lazily fetch the synthetic corpus (about 2.6 MB), cached after the first call. */
  corpus: () => Promise<Corpus>;
  /** The checkpoint trained by ml/train.py (what ships in the repo). */
  shippedBrain: NoodleBrain | null;
  /** The most recent weights from the in-browser Training Gym, if any. */
  liveBrain: NoodleBrain | null;
  /** Make a brain the one the whole town uses. */
  useBrain: (b: NoodleBrain, source: 'shipped' | 'live') => void;
  toast: (msg: string, kind?: 'ok' | 'bad' | 'info') => void;
}
