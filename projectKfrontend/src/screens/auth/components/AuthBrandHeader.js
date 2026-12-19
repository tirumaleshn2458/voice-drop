import React, { memo } from 'react';
import { Image, StyleSheet } from 'react-native';

import { APP_CONFIG } from '../../../config';
import { RText } from '../../../RivalarcUI/components/RText';
import { RView } from '../../../RivalarcUI/components/RView';

const AuthBrandHeaderBase = ({
  title = '',
  subtitle = '',
  compact = false,
  showBrandName = true,
}) => (
  <RView center style={[styles.container, compact ? styles.containerCompact : null]}>
    <Image
      source={APP_CONFIG?.branding?.logoSource}
      resizeMode="contain"
      style={compact ? styles.logoCompact : styles.logo}
      accessibilityLabel={`${APP_CONFIG?.branding?.appName || 'VoiceDrop'} logo`}
    />
    {showBrandName ? (
      <RText
        type="T1"
        color="primary"
        weight="semibold"
        center
        style={compact ? styles.brandCompact : styles.brand}
      >
        {APP_CONFIG?.branding?.appName || 'VoiceDrop'}
      </RText>
    ) : null}
    {title ? (
      <RText type="T1" color="textPrimary" weight="semibold" center style={styles.title}>
        {title}
      </RText>
    ) : null}
    {subtitle ? (
      <RText type="T4" color="textLow" center style={styles.subtitle}>
        {subtitle}
      </RText>
    ) : null}
  </RView>
);

export const AuthBrandHeader = memo(AuthBrandHeaderBase);
AuthBrandHeader.displayName = 'AuthBrandHeader';

const styles = StyleSheet.create({
  container: {
    width: '100%',
    paddingBottom: 24,
  },
  containerCompact: {
    paddingBottom: 14,
  },
  logo: {
    width: 64,
    height: 64,
  },
  logoCompact: {
    width: 48,
    height: 48,
  },
  brand: {
    marginTop: 7,
    fontSize: 32,
  },
  brandCompact: {
    marginTop: 4,
    fontSize: 24,
  },
  title: {
    marginTop: 14,
  },
  subtitle: {
    maxWidth: 330,
    marginTop: 8,
    lineHeight: 21,
  },
});
