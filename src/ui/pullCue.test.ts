import { describe, expect, it, vi } from 'vitest';
import { buzzOnArm, cueStyle, pullProgress } from './PullCue';

describe('pull cue', () => {
  it('goes 0 to 1 with the pull, no further', () => {
    expect(pullProgress(0, 36)).toBe(0);
    expect(pullProgress(18, 36)).toBe(0.5);
    expect(pullProgress(80, 36)).toBe(1);
    expect(pullProgress(-5, 36)).toBe(0);
  });

  it('buzzes once, on the way out across the line only', () => {
    const vibrate = vi.fn();
    vi.stubGlobal('navigator', { vibrate });
    buzzOnArm(30, 40, 36); // crosses out
    buzzOnArm(40, 50, 36); // already past
    buzzOnArm(50, 20, 36); // back
    expect(vibrate).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });

  it('comes in from the side the finger pulls from and rests in place', () => {
    expect(cueStyle(1, 'left').transform).toBe('translateX(0px) scale(1)');
    expect(cueStyle(1, 'below').transform).toBe('translateY(0px) scale(1)');
    expect(cueStyle(0, 'left').transform).toContain('translateX(-12px)');
    expect(cueStyle(0, 'below').transform).toContain('translateY(12px)');
  });
});
