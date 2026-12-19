import { composeRViewStyles, resolveRViewStyle } from '../src/RivalarcUI/components/RView';
import { resolveRTextStyle } from '../src/RivalarcUI/components/RText';
import { resolveRTouchStyle } from '../src/RivalarcUI/components/rTouchStyle';

const COLORS = {
  primary: '#4680c6',
  textHigh: '#ffffff',
  shadow: 'rgba(0,0,0,0.3)',
};

describe('RivalarcUI prop resolvers', () => {
  it('resolveRViewStyle supports token + raw spacing and layout props', () => {
    const style = resolveRViewStyle(
      {
        p: 'md',
        mt: 18,
        w: '100%',
        minH: 44,
        justify: 'between',
        items: 'center',
        bw: 'thin',
        bc: 'primary',
        br: 'lg',
        position: 'absolute',
        bottom: 20,
      },
      COLORS
    );

    expect(style.padding).toBe(12);
    expect(style.marginTop).toBe(18);
    expect(style.width).toBe('100%');
    expect(style.minHeight).toBe(44);
    expect(style.justifyContent).toBe('space-between');
    expect(style.alignItems).toBe('center');
    expect(style.borderWidth).toBe(1);
    expect(style.borderColor).toBe('#4680c6');
    expect(style.borderRadius).toBe(16);
    expect(style.position).toBe('absolute');
    expect(style.bottom).toBe(20);
  });

  it('RView keeps caller style precedence (style comes after resolved props)', () => {
    const merged = composeRViewStyles({ width: 100 }, { width: 55 });
    expect(Array.isArray(merged)).toBe(true);
    expect(merged[0].width).toBe(100);
    expect(merged[1].width).toBe(55);
  });

  it('resolveRTextStyle supports align/opacity/transform helpers', () => {
    const style = resolveRTextStyle(
      {
        type: 'T5',
        align: 'right',
        opacity: 'l2',
        letterSpacing: 1.2,
        lineHeight: 22,
        transform: 'uppercase',
        color: 'primary',
      },
      COLORS
    );

    expect(style.textAlign).toBe('right');
    expect(style.opacity).toBe(0.5);
    expect(style.letterSpacing).toBe(1.2);
    expect(style.lineHeight).toBe(22);
    expect(style.textTransform).toBe('uppercase');
    expect(style.color).toBe('#4680c6');
  });

  it('resolveRTouchStyle supports fullWidth + token opacity + dimensions', () => {
    const style = resolveRTouchStyle({
      fullWidth: true,
      opacity: 'l3',
      h: 48,
      position: 'absolute',
      top: 10,
      right: 12,
    });

    expect(style.width).toBe('100%');
    expect(style.opacity).toBe(0.75);
    expect(style.height).toBe(48);
    expect(style.position).toBe('absolute');
    expect(style.top).toBe(10);
    expect(style.right).toBe(12);
  });
});
