import React from 'react';
import { StyleSheet } from 'react-native';

import { RText } from '../../RivalarcUI/components/RText';
import { RTouch } from '../../RivalarcUI/components/RTouch';
import { RView } from '../../RivalarcUI/components/RView';
import { RIcon } from '../../RivalarcUI/components/RIcon';
import { Animated, Ring, usePop, useSettle } from '../../RivalarcUI/animations';
import { useTheme } from '../../customStyles/main';

/**
 * Post-drop confirmation ("Your drop is live") — matches the VoiceDrop v2 reference.
 *
 * NOTE: the current create flow (useVoiceDropCreateFlow) returns to IDLE with a
 * toast on upload success; this reference state had no existing implementation.
 * This is a drop-in presentational component — render it on upload success and
 * wire onBackToExplore (reset to IDLE) + onViewMyDrops (navigate to My Drops).
 *
 * Animation: coral ripple + a coral ring that "settles" to blue over 3s (vd-settle),
 * with the check popping in (vd-pop). Coral is used only for the live moment.
 */
export const PostDropConfirmation = ({ onBackToExplore, onViewMyDrops }) => {
  const theme = useTheme();
  const colors = theme?.themeColors || {};

  const settleStyle = useSettle({
    duration: 3000,
    holdRatio: 0.55,
    fromBorder: colors.live || '#FF6B5A',
    fromFill: colors.liveSoft || 'rgba(255,107,90,0.16)',
    toBorder: colors.primaryFade || 'rgba(77,166,255,0.5)',
    toFill: colors.primarySoft || 'rgba(77,166,255,0.12)',
  });
  const checkPop = usePop({ duration: 500 });

  return (
    <RView flex1 bg="bgScrim" justify="center" itemsCenter px="lg">
      {/* Settling ring cluster */}
      <RView w={170} h={170} center style={styles.ringWrap}>
        <Ring color={colors.live || '#FF6B5A'} borderWidth={1.5} duration={1700} />
        <Animated.View style={[styles.settleRing, settleStyle]} />
        <Animated.View style={checkPop}>
          <RView w={52} h={52} br={26} center bg="bgCard" bw={1} bc="strokeMed">
            <RIcon name="check" size={22} color="primary" strokeWidth={2} />
          </RView>
        </Animated.View>
      </RView>

      <RView mt="xl" itemsCenter gap="sm" style={styles.copy}>
        <RText type="T1" family="display" center>
          Your drop is live
        </RText>
        <RText type="T3" color="textLow" center lineHeight={21}>
          Anyone within 400 ft can hear it for the next 24 hours. We'll tell you when
          it gets its first listen.
        </RText>
      </RView>

      <RView style={styles.actions} itemsCenter gap="md">
        <RTouch onPress={onBackToExplore} enableSpring springScale={0.98} style={styles.primaryBtn}>
          <RView bg="primary" br="buttonLg" py="md" itemsCenter style={styles.primaryBtnInner}>
            <RText type="T2" color="textInverse">
              Back to Explore
            </RText>
          </RView>
        </RTouch>
        <RTouch onPress={onViewMyDrops} hitSlop={8}>
          <RText type="T3_Medium" color="primary">
            View in My Drops
          </RText>
        </RTouch>
      </RView>
    </RView>
  );
};

const styles = StyleSheet.create({
  ringWrap: { marginTop: 40 },
  settleRing: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 9999,
    borderWidth: 1.5,
  },
  copy: { maxWidth: 320 },
  actions: { position: 'absolute', left: 24, right: 24, bottom: 56 },
  primaryBtn: { width: '100%' },
  primaryBtnInner: { width: '100%' },
});
