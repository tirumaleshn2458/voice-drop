import fs from 'fs';
import path from 'path';

import { ICONS } from '../src/RivalarcUI/assets/icons';

const REQUIRED_KEYS = [
  'lock-square',
  'user-circle',
  'search',
  'user-outline',
  'shield-check',
  'bell',
  'pin',
  'edit-pen',
  'cloud',
  'headset',
  'info-circle',
  'logout',
  'mail',
  'user-remove',
  'trash',
  'volume-off',
  'sun',
  'moon',
  'device-mobile',
  'chevron-right',
  'chevron-left',
  'document',
  'bug',
  'activity',
  'users',
  'wifi',
  'hourglass',
  'bulb',
  'nav-back',
];

describe('settings pack icons', () => {
  it('renders all required icon keys at 20 and 24 without clipping errors', () => {
    REQUIRED_KEYS.forEach((key) => {
      const Icon = ICONS[key];
      expect(Icon).toBeTruthy();
      expect(() => Icon({ size: 20, color: '#866CF4' })).not.toThrow();
      expect(() => Icon({ size: 24, color: '#866CF4' })).not.toThrow();
      expect(Icon({ size: 20, color: '#866CF4' })).toBeTruthy();
      expect(Icon({ size: 24, color: '#866CF4' })).toBeTruthy();
    });
  });

  it('uses single-color pipeline with no hardcoded hex colors', () => {
    const iconFile = path.join(__dirname, '../src/RivalarcUI/assets/icons/settingsPack.js');
    const source = fs.readFileSync(iconFile, 'utf8');
    expect(source).not.toMatch(/#[0-9A-Fa-f]{3,8}/);
  });
});
