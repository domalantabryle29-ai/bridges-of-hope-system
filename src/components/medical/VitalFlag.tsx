import { ArrowDown, ArrowUp, HelpCircle } from 'lucide-react';
import { FLAG_WORD, type Flag } from '../../lib/vitals';

/** Abnormal marker: an arrow plus a word, never colour alone. */
export default function VitalFlag({ flag, short }: { flag: Flag; short?: boolean }) {
  if (!flag) return null;
  const Icon = flag === 'high' ? ArrowUp : flag === 'low' ? ArrowDown : HelpCircle;
  return (
    <span className={`vflag ${flag}`}>
      <Icon size={12} strokeWidth={2.6} aria-hidden />
      <span className={short ? 'sr-only' : undefined}>{FLAG_WORD[flag]}</span>
    </span>
  );
}
