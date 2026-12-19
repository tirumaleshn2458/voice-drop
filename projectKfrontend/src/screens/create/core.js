import React, { useEffect, useMemo } from 'react';
import {
  Dimensions,
  StyleSheet,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Svg, { Circle } from 'react-native-svg';
import Reanimated, {
  cancelAnimation,
  Easing as ReanimatedEasing,
  interpolate,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { RIcon } from '../../RivalarcUI/components/RIcon';
import { RTextField } from '../../RivalarcUI/components/RInput';
import { RText } from '../../RivalarcUI/components/RText';
import { RTouch } from '../../RivalarcUI/components/RTouch';
import { RView } from '../../RivalarcUI/components/RView';
import { DS } from '../../RivalarcUI/designSystem';
import { usePulse } from '../../RivalarcUI/animations';
import { useTheme } from '../../customStyles/main';
import { CREATE_FLOW_STATE } from '../feed/hooks/useVoiceDropCreateFlow';
import { buildPreviewWaveWindow } from './previewWaveformWindow';

const { width, height } = Dimensions.get('window');

const MAX_RECORDING_DURATION_MS = 60000;
const DEFAULT_PREVIEW_WAVEFORM = Array.from(
  { length: 64 },
  (_, index) => 18 + (index % 8) * 5,
);

const WAVE_BAR_WIDTH = 3;
const WAVE_BAR_GAP = 2;
const WAVE_BAR_STEP = WAVE_BAR_WIDTH + WAVE_BAR_GAP;
const RECORDING_WAVEFORM_VIEWPORT_WIDTH = 94; // adjust this to control live waveform width in recording bar
const WAVE_VIEWPORT_WIDTH = Math.min(
  width * 0.44,
  RECORDING_WAVEFORM_VIEWPORT_WIDTH,
);
const WAVE_VIEWPORT_HEIGHT = 22;
const MAX_CENTER_VISIBLE_BARS =
  Math.ceil(WAVE_VIEWPORT_WIDTH / WAVE_BAR_STEP) + 10;

const STOP_BUTTON_SIZE = 50; // single control for stop control sizing
const STOP_RING_SIZE = STOP_BUTTON_SIZE + 18;
const STOP_RING_STROKE = 5;
const STOP_RING_RADIUS = STOP_RING_SIZE / 2 - STOP_RING_STROKE;
const STOP_RING_CIRCUMFERENCE = 2 * Math.PI * STOP_RING_RADIUS;
const STOP_BUTTON_RADIUS = STOP_BUTTON_SIZE / 2;
const STOP_BUTTON_INNER_SIZE = Math.max(
  10,
  Math.round(STOP_BUTTON_SIZE * 0.31),
);

const AnimatedCircle = Reanimated.createAnimatedComponent(Circle);
// Live recording spectrum uses the coral live-accent gradient (real-time state).
const FREQUENCY_COLOR_STOPS = ['#FF6B5A', '#FF6B5A', '#FF8A7C', '#FFB2A8'];

const formatClock = durationMs => {
  const totalSeconds = Math.max(0, Math.floor(Number(durationMs || 0) / 1000));
  const minutes = String(Math.floor(totalSeconds / 60)).padStart(2, '0');
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  return `${minutes}:${seconds}`;
};

const clampPeak = value => {
  const parsed = Number(value || 0);
  if (!Number.isFinite(parsed)) {
    return 0;
  }

  return Math.max(0, Math.min(100, Math.round(parsed)));
};

const clamp01 = value => {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.max(0, Math.min(1, value));
};

const PREVIEW_SIDE_CONTROL_SIZE = Math.max(
  50,
  Math.min(62, Math.round(width * 0.155)),
);
const PREVIEW_MAIN_PLAY_OUTER_SIZE = Math.max(
  96,
  Math.min(118, Math.round(width * 0.298)),
);
const PREVIEW_MAIN_PLAY_INNER_SIZE = Math.round(
  PREVIEW_MAIN_PLAY_OUTER_SIZE * 0.67,
);
const PREVIEW_MAIN_PLAY_ICON_SIZE = Math.max(
  24,
  Math.round(PREVIEW_MAIN_PLAY_INNER_SIZE * 0.41),
);
const PREVIEW_PANEL_MAX_HEIGHT = Math.max(430, Math.min(620, height - 168));

const hexToRgb = hex => {
  const normalized = `${hex}`.replace('#', '');
  const value =
    normalized.length === 3
      ? normalized
          .split('')
          .map(char => `${char}${char}`)
          .join('')
      : normalized;

  return {
    r: parseInt(value.slice(0, 2), 16),
    g: parseInt(value.slice(2, 4), 16),
    b: parseInt(value.slice(4, 6), 16),
  };
};

const toHexPair = value => {
  const clamped = Math.max(0, Math.min(255, Math.round(value)));
  return clamped.toString(16).padStart(2, '0').toUpperCase();
};

const interpolateHexColor = (startHex, endHex, t) => {
  const start = hexToRgb(startHex);
  const end = hexToRgb(endHex);
  const ratio = clamp01(t);

  const r = start.r + (end.r - start.r) * ratio;
  const g = start.g + (end.g - start.g) * ratio;
  const b = start.b + (end.b - start.b) * ratio;

  return `#${toHexPair(r)}${toHexPair(g)}${toHexPair(b)}`;
};

const resolveFrequencyBarColor = (peak, age) => {
  const peakRatio = clampPeak(peak) / 100;
  const ageRatio = clamp01((age % 10) / 10);
  const colorRatio = clamp01(peakRatio * 0.75 + ageRatio * 0.25);

  const segments = FREQUENCY_COLOR_STOPS.length - 1;
  const scaled = colorRatio * segments;
  const index = Math.min(segments - 1, Math.floor(scaled));
  const localRatio = scaled - index;

  return interpolateHexColor(
    FREQUENCY_COLOR_STOPS[index],
    FREQUENCY_COLOR_STOPS[index + 1],
    localRatio,
  );
};

const toBarHeight = peak => {
  const normalized = clampPeak(peak) / 100;
  const expanded = Math.pow(normalized, 0.63);
  return 5 + expanded * 16;
};

const RecordingWaveCenterTimeline = ({
  peaks = [],
  isActive = false,
  frameIntervalMs = 34,
  viewportWidth = WAVE_VIEWPORT_WIDTH,
}) => {
  const driftPx = useSharedValue(0);

  const sourcePeaks = useMemo(() => {
    const normalized = Array.isArray(peaks)
      ? peaks.map(peak => clampPeak(peak))
      : [];
    if (normalized.length === 0) {
      return isActive ? [10] : [];
    }
    return normalized.slice(0, MAX_CENTER_VISIBLE_BARS);
  }, [isActive, peaks]);

  const originLeft = Math.max(0, viewportWidth / 2 - WAVE_BAR_WIDTH / 2);

  const animatedTrackStyle = useAnimatedStyle(() => {
    return {
      transform: [{ translateX: -driftPx.value }],
    };
  });

  useEffect(() => {
    if (!isActive || sourcePeaks.length === 0) {
      cancelAnimation(driftPx);
      driftPx.value = 0;
      return;
    }

    const duration = Math.max(
      24,
      Math.min(128, Math.round(Number(frameIntervalMs || 34) * 1.08)),
    );
    cancelAnimation(driftPx);
    driftPx.value = 0;
    driftPx.value = withTiming(WAVE_BAR_STEP, {
      duration,
      easing: ReanimatedEasing.linear,
    });
  }, [driftPx, frameIntervalMs, isActive, sourcePeaks.length]);

  return (
    <RView
      flex1
      w={viewportWidth}
      h={WAVE_VIEWPORT_HEIGHT}
      overflow="hidden"
      center
    >
      <Reanimated.View
        pointerEvents="none"
        style={[STATIC_CREATE_PANEL_STYLES.waveTickerLayer, animatedTrackStyle]}
      >
        {sourcePeaks.map((peak, age) => {
          const barHeight = toBarHeight(peak);
          const barColor = resolveFrequencyBarColor(peak, age);
          return (
            <RView
              key={`recording-wave-${age}`}
              position="absolute"
              w={WAVE_BAR_WIDTH}
              br={2}
              left={originLeft - age * WAVE_BAR_STEP}
              h={barHeight}
              top={(WAVE_VIEWPORT_HEIGHT - barHeight) / 2}
              opacity={Math.max(0.22, 1 - age * 0.03)}
              bg={barColor}
            />
          );
        })}
      </Reanimated.View>
    </RView>
  );
};

const PREVIEW_CLUSTER_BAR_COUNT = 25;
const PREVIEW_CLUSTER_BAR_WIDTH = 4;
const PREVIEW_CLUSTER_BAR_GAP = 2;
const PREVIEW_CLUSTER_INACTIVE_HEX = '#2A3142'; // waveform track (reference)
const PREVIEW_CLUSTER_ACTIVE_HEX = '#4DA6FF'; // played bars (structural blue)
const STATIC_CREATE_PANEL_STYLES = StyleSheet.create({
  waveTickerLayer: {
    ...StyleSheet.absoluteFillObject,
  },
  previewWaveClusterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    minHeight: 64,
    marginTop: 4,
    marginBottom: 12,
  },
});

const PreviewWaveCluster = ({
  peaks = [],
  progress = 0,
  inactiveColor = PREVIEW_CLUSTER_INACTIVE_HEX,
  activeColor = PREVIEW_CLUSTER_ACTIVE_HEX,
}) => {
  const source =
    Array.isArray(peaks) && peaks.length > 0 ? peaks : DEFAULT_PREVIEW_WAVEFORM;
  const { bars, centerIndex } = useMemo(
    () =>
      buildPreviewWaveWindow({
        peaks: source,
        progress,
        visibleCount: PREVIEW_CLUSTER_BAR_COUNT,
      }),
    [source, progress],
  );

  return (
    <RView style={STATIC_CREATE_PANEL_STYLES.previewWaveClusterRow}>
      {bars.map(bar => {
        const distanceFromCenter = Math.abs(bar.slotIndex - centerIndex);
        const distanceOpacity = Math.max(0.15, 1 - distanceFromCenter * 0.14);
        const normalizedPeak = clampPeak(bar.peak) / 100;
        const expandedPeak = Math.pow(normalizedPeak, 0.68);
        const barHeight = 6 + expandedPeak * 46;
        const activeLevel = clamp01(bar.activeLevel);
        const barColor = interpolateHexColor(
          inactiveColor,
          activeColor,
          activeLevel,
        );
        const barOpacity = distanceOpacity * (0.25 + activeLevel * 0.75);
        return (
          <RView
            key={`preview-cluster-${bar.slotIndex}`}
            w={PREVIEW_CLUSTER_BAR_WIDTH}
            br={3}
            mx={PREVIEW_CLUSTER_BAR_GAP}
            h={barHeight}
            opacity={bar.hasData ? barOpacity : 0}
            bg={bar.hasData ? barColor : 'transparent'}
          />
        );
      })}
    </RView>
  );
};

// Live "recording" indicator dot — coral, vd-pulse (real-time state).
const RecordingPulseDot = ({ color, size = 8 }) => {
  const pulseStyle = usePulse({ duration: 1100 });
  return (
    <Reanimated.View
      style={[
        { width: size, height: size, borderRadius: size / 2, backgroundColor: color },
        pulseStyle,
      ]}
    />
  );
};

export const CreateFlowPanel = ({
  createState,
  title,
  onChangeTitle,
  statusMessage,
  recordingDurationMs,
  liveWaveform = [],
  liveFrameIntervalMs = 34,
  waveformPeaks = [],
  previewDurationMs,
  previewPositionMs,
  isPreviewPlaying,
  onStopRecording,
  onRetake,
  onTogglePreviewPlay,
  onUpload,
  onPreviewSeekStart,
  onPreviewSeekChange,
  onPreviewSeekCommit,
  onCloseCreate,
}) => {
  const theme = useTheme();
  const colors = theme?.themeColors;
  const styles = useMemo(() => createStyles(colors), [colors]);
  const recordingProgress = useSharedValue(0);
  const previewBars =
    waveformPeaks.length > 0 ? waveformPeaks : DEFAULT_PREVIEW_WAVEFORM;
  const previewMaxDuration = Math.max(previewDurationMs, 1);
  const previewProgress = Math.min(
    1,
    Math.max(0, previewPositionMs / previewMaxDuration),
  );
  const recordingProgressValue = Math.max(
    0,
    Math.min(1, Number(recordingDurationMs || 0) / MAX_RECORDING_DURATION_MS),
  );
  const displayRecordingProgress =
    createState === CREATE_FLOW_STATE.RECORDING
      ? Math.max(0.01, recordingProgressValue)
      : recordingProgressValue;

  const recordingRingAnimatedProps = useAnimatedProps(() => {
    return {
      strokeDashoffset: interpolate(
        recordingProgress.value,
        [0, 1],
        [STOP_RING_CIRCUMFERENCE, 0],
      ),
    };
  });

  useEffect(() => {
    if (createState !== CREATE_FLOW_STATE.RECORDING) {
      cancelAnimation(recordingProgress);
      recordingProgress.value = 0;
      return;
    }

    const tweenDuration = Math.max(
      20,
      Math.min(120, Math.round(Number(liveFrameIntervalMs || 34))),
    );
    recordingProgress.value = withTiming(displayRecordingProgress, {
      duration: tweenDuration,
      easing: ReanimatedEasing.linear,
    });
  }, [
    createState,
    displayRecordingProgress,
    liveFrameIntervalMs,
    recordingProgress,
  ]);

  if (
    createState !== CREATE_FLOW_STATE.RECORDING &&
    createState !== CREATE_FLOW_STATE.PREVIEW
  ) {
    return null;
  }
  const isRecordingState = createState === CREATE_FLOW_STATE.RECORDING;

  const seekPreviewByDelta = deltaMs => {
    const nextValue = Math.max(
      0,
      Math.min(previewMaxDuration, previewPositionMs + deltaMs),
    );
    onPreviewSeekStart?.();
    onPreviewSeekChange?.(nextValue);
          onPreviewSeekCommit?.(nextValue);
  };

  if (isRecordingState) {
    return (
      <RView
        style={styles.panelShadow}
        br={56}
        pl={18}
        pr={10}
        py={10}
        bw={1}
        bc="transparent"
        bg="bgInput"
      >
        <RView row itemsCenter between flex1>
          <RTouch
            onPress={onCloseCreate}
            enableSpring
            springScale={0.92}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            w={40}
            h={40}
          >
            <RView center w={34} h={34} br={17}>
              <RIcon name="close" size={21} color="textSecondary" />
            </RView>
          </RTouch>

          <RView gap="sm">
            <RView row justify="center" itemsCenter>
              <RText
                type="T1"
                weight="semibold"
                color="textHigh"
                letterSpacing={1.2}
                style={styles.recordingTimerText}
              >
                {formatClock(recordingDurationMs)}
              </RText>
              <RecordingWaveCenterTimeline
                peaks={liveWaveform}
                isActive
                frameIntervalMs={liveFrameIntervalMs}
                viewportWidth={WAVE_VIEWPORT_WIDTH}
              />
            </RView>
            <RView row itemsCenter justify="center" gap="xs">
              <RecordingPulseDot color={colors?.live || colors?.recordActive} size={7} />
              <RText type="T5" color="live" letterSpacing={4.2}>
                RECORDING...
              </RText>
            </RView>
          </RView>

          <RView center w={STOP_RING_SIZE} h={STOP_RING_SIZE}>
            <Svg
              width={STOP_RING_SIZE}
              height={STOP_RING_SIZE}
              style={styles.stopProgressSvg}
            >
              <Circle
                cx={STOP_RING_SIZE / 2}
                cy={STOP_RING_SIZE / 2}
                r={STOP_RING_RADIUS}
                stroke={colors?.borderMedium || 'rgba(130,93,220,0.28)'}
                strokeWidth={STOP_RING_STROKE}
                fill="transparent"
              />
              <AnimatedCircle
                cx={STOP_RING_SIZE / 2}
                cy={STOP_RING_SIZE / 2}
                r={STOP_RING_RADIUS}
                stroke={colors?.live || colors?.recordActive || '#FF6B5A'}
                strokeWidth={STOP_RING_STROKE}
                fill="transparent"
                strokeDasharray={`${STOP_RING_CIRCUMFERENCE} ${STOP_RING_CIRCUMFERENCE}`}
                animatedProps={recordingRingAnimatedProps}
                strokeLinecap="round"
                transform={`rotate(-90 ${STOP_RING_SIZE / 2} ${
                  STOP_RING_SIZE / 2
                })`}
              />
            </Svg>

            <RTouch
              onPress={onStopRecording}
              accessibilityRole="button"
              accessibilityLabel="Stop recording"
              accessibilityState={{ busy: false }}
              enableSpring
              springScale={0.92}
              w={STOP_BUTTON_SIZE}
              h={STOP_BUTTON_SIZE}
            >
              <RView
                center
                w={STOP_BUTTON_SIZE}
                h={STOP_BUTTON_SIZE}
                br={STOP_BUTTON_RADIUS}
                bg="transparent"
                bw={2}
                bc="live"
                style={styles.stopCircleShadow}
              >
                <RView
                  w={STOP_BUTTON_INNER_SIZE}
                  h={STOP_BUTTON_INNER_SIZE}
                  br={8}
                  bg="live"
                />
              </RView>
            </RTouch>
          </RView>
        </RView>
        {!!statusMessage && (
          <RView mt={10}>
            <RText type="T6" color="textMedium" center>
              {statusMessage}
            </RText>
          </RView>
        )}
      </RView>
    );
  }

  const themeGradients = theme?.themeGradients || {};
  const plainTextPrimary = colors?.textPrimary || '#F2F5FA';
  const plainTextSecondary = colors?.textSecondary || '#C6CDDD';
  const plainTextInverse = colors?.textInverse || '#FFFFFF';
  const plainAccent = colors?.primary || '#4DA6FF';
  const plainPanelBg = colors?.surfaceElevated || '#131A2E';
  const plainPanelBorder = colors?.borderSoft || 'rgba(103, 130, 197, 0.35)';
  const plainPanelMuted = colors?.surfaceMuted || 'rgba(6, 17, 46, 0.72)';
  const plainPanelInteractive = colors?.surfaceInteractive || plainPanelMuted;
  const plainPanelGradient = themeGradients?.card?.score || [
    plainPanelBg,
    colors?.surface || plainPanelBg,
    plainPanelBg,
  ];
  const plainPlayGradient = themeGradients?.cta?.play || [
    plainAccent,
    colors?.accent || '#4DA6FF',
  ];
  const plainUploadGradient = themeGradients?.semantic?.brandPrimary || [
    plainAccent,
    colors?.accent || '#4DA6FF',
  ];

  return (
    <RView
      radius={'xl'}
      
      style={[        
        {
          overflow: 'hidden',
          backgroundColor: plainPanelBg,
          borderColor: plainPanelBorder,
        },
      ]}
    >
      <LinearGradient
        colors={plainPanelGradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.previewPanelGradient}
      >
        <RView
          p={'md'}
          gap={'md'}
          
        >

          <RView row itemsCenter between p={'md'}>
            <RView row itemsCenter gap={'sm'}>
              <RIcon name="audio-wave" size={20} color={plainAccent} />
              <RText
                type="T2"
                weight="700"
                numberOfLines={1}                
              >
                Previewing Echo
              </RText>
            </RView>
            <RView row itemsCenter>
              <RText
                type="T4"
                weight="700"
                color={plainAccent}
              >
                {formatClock(previewPositionMs)}
              </RText>
              <RText
                type="T4"
                weight="600"
                color={plainTextSecondary}
              >
                {' '}
                / {formatClock(previewDurationMs)}
              </RText>
            </RView>
          </RView>

          <PreviewWaveCluster
            peaks={previewBars}
            progress={previewProgress}
            inactiveColor={colors?.textDisabled || PREVIEW_CLUSTER_INACTIVE_HEX}
            activeColor={
              colors?.audioWave || colors?.accent || PREVIEW_CLUSTER_ACTIVE_HEX
            }
          />

          <RView style={styles.previewControlRow}>
            <RTouch
              onPress={() => seekPreviewByDelta(-10000)}
              enableSpring
              springScale={0.95}
              style={styles.previewControlTouch}
            >
              <RView
                style={[
                  styles.previewControlCircle,
                  {
                    backgroundColor: plainPanelInteractive,
                    borderColor: plainPanelBorder,
                  },
                ]}
              >
                <RIcon name="skip-backward" size={26} color={plainAccent} />
              </RView>
            </RTouch>

            <RTouch
              onPress={onTogglePreviewPlay}
              accessibilityRole="button"
              accessibilityLabel={isPreviewPlaying ? 'Pause preview' : 'Play preview'}
              accessibilityState={{ selected: isPreviewPlaying }}
              enableSpring
              springScale={0.95}
              style={styles.previewMainPlayTouch}
            >
              <RView
                style={[
                  styles.previewMainPlayOuter,
                  {
                    borderColor: colors?.borderFocus || plainAccent,
                  },
                ]}
              >
                <LinearGradient
                  colors={plainPlayGradient}
                  start={{ x: 0.1, y: 0.1 }}
                  end={{ x: 0.9, y: 0.9 }}
                  style={styles.previewMainPlayInner}
                >
                  <RIcon
                    name={isPreviewPlaying ? 'pause' : 'play'}
                    size={PREVIEW_MAIN_PLAY_ICON_SIZE}
                    color={plainTextInverse}
                  />
                </LinearGradient>
              </RView>
            </RTouch>

            <RTouch
              onPress={() => seekPreviewByDelta(10000)}
              enableSpring
              springScale={0.95}
              style={styles.previewControlTouch}
            >
              <RView
                style={[
                  styles.previewControlCircle,
                  {
                    backgroundColor: plainPanelInteractive,
                    borderColor: plainPanelBorder,
                  },
                ]}
              >
                <RIcon name="skip-forward" size={26} color={plainAccent} />
              </RView>
            </RTouch>
          </RView>

          <RTextField
            rootStyle={styles.previewCaptionWrap}
            containerStyle={[
              styles.previewCaptionFieldContainer,
              {
                backgroundColor: plainPanelMuted,
                borderColor: plainPanelBorder,
              },
            ]}
            inputStyle={[styles.previewCaptionInput, { color: plainTextPrimary }]}
            counterStyle={[
              styles.previewCaptionCount,
              { color: plainTextSecondary },
            ]}
            leftElement={<RIcon name="edit-pen" size={18} color={plainAccent} />}
            showCounter
            maxLength={120}
            autoCapitalize="sentences"
            returnKeyType="done"
            placeholder="Add a caption..."
            value={title}
            onChangeText={onChangeTitle}
            keyboardAvoidDynamic
            keyboardAvoidPadding={10}
          />

          <RTouch
            onPress={onRetake}
            accessibilityRole="button"
            accessibilityLabel="Record again"
            style={styles.previewRetakeButton}
          >
            <RIcon name="microphone" size={18} color={plainAccent} />
            <RText type="T4" color="primary" weight="semibold" style={styles.previewRetakeText}>
              Record again
            </RText>
          </RTouch>

          <RView row center>
            <RView flex1>
              <RTouch
                onPress={onCloseCreate}
                accessibilityRole="button"
                accessibilityLabel="Discard recording"
                enableSpring
                springScale={0.97}
                style={styles.previewDiscardButtonWrap}
              >
                <RView
                  style={[
                    styles.previewDiscardButton,
                    {
                      backgroundColor: plainPanelMuted,
                      borderColor: plainPanelBorder,
                    },
                  ]}
                >
                  <RText type="T3" weight="bold" color='textHigh'>
                    Discard
                  </RText>
                </RView>
              </RTouch>
            </RView>

            <RView flex1>
              <RTouch
                onPress={onUpload}
                accessibilityRole="button"
                accessibilityLabel="Post Echo"
                enableSpring
                springScale={0.97}
                style={styles.previewUploadButtonWrap}
              >
                <LinearGradient
                  colors={plainUploadGradient}
                  start={{ x: 0, y: 0.2 }}
                  end={{ x: 1, y: 0.8 }}
                  style={styles.previewUploadButton}
                >
                  <RView style={styles.previewUploadContent}>                    
                    <RText type="T3" weight="bold" color='textInverse'>
                      Post Echo
                    </RText>
                  </RView>
                </LinearGradient>
              </RTouch>
            </RView>
          </RView>

          {statusMessage ? (
            <RText
              type="T6"
              center
              style={[styles.previewStatusText, { color: plainTextSecondary }]}
            >
              {statusMessage}
            </RText>
          ) : null}
        </RView>
      </LinearGradient>
    </RView>
  );
};

const createStyles = (colors = {}) =>
  StyleSheet.create({
    panelShadow: {
      shadowColor: colors.shadow || '#000000',
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: 0.3,
      shadowRadius: 14,
      elevation: 10,
    },
    recordingTimerText: {
      marginRight: 10,
      includeFontPadding: false,
    },
    waveTickerLayer: {
      ...StyleSheet.absoluteFillObject,
    },
    stopProgressSvg: {
      position: 'absolute',
    },
    stopCircleShadow: {
      shadowColor: colors.primary || '#4DA6FF',
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: 0.3,
      shadowRadius: 12,
      elevation: 10,
    },
    previewPlainShell: {
      borderRadius: DS.RADIUS.xl,
      borderWidth: DS.BORDERS.thin,      
      overflow: 'hidden',
    },
    previewPanelGradient: {
      flex: 1,
    },
    previewPanelScrollContent: {
      paddingHorizontal: DS.SPACING.md,
      paddingTop: DS.SPACING.sm,
      paddingBottom: DS.SPACING.md,
    },
    previewGrabber: {
      width: 48,
      height: 5,
      borderRadius: 2.5,
      backgroundColor: 'rgba(154,172,230,0.32)',
      alignSelf: 'center',
      marginBottom: DS.SPACING.md,
    },
    previewHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: DS.SPACING.sm,
    },
    previewHeaderLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      flex: 1,
      minWidth: 0,
    },
    previewTitleText: {
      marginLeft: DS.SPACING.sm,
      letterSpacing: -0.1,
      flexShrink: 1,
    },
    previewTimeText: {
      letterSpacing: 0.1,
    },
    previewControlRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: DS.SPACING.md,
      paddingHorizontal: DS.SPACING.xs,
    },
    previewRetakeButton: {
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: DS.SPACING.sm,
    },
    previewRetakeText: {
      marginLeft: DS.SPACING.xs,
    },
    previewControlTouch: {
      alignItems: 'center',
      justifyContent: 'center',
    },
    previewControlCircle: {
      width: PREVIEW_SIDE_CONTROL_SIZE,
      height: PREVIEW_SIDE_CONTROL_SIZE,
      borderRadius: PREVIEW_SIDE_CONTROL_SIZE / 2,
      borderWidth: DS.BORDERS.thin,
      alignItems: 'center',
      justifyContent: 'center',
    },
    previewMainPlayTouch: {
      alignItems: 'center',
      justifyContent: 'center',
    },
    previewMainPlayOuter: {
      width: PREVIEW_MAIN_PLAY_OUTER_SIZE,
      height: PREVIEW_MAIN_PLAY_OUTER_SIZE,
      borderRadius: PREVIEW_MAIN_PLAY_OUTER_SIZE / 2,
      borderWidth: DS.BORDERS.thin,
      backgroundColor: 'rgba(17, 25, 61, 0.44)',
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: colors.primary || '#4DA6FF',
      shadowOffset: { width: 0, height: 14 },
      shadowOpacity: 0.35,
      shadowRadius: 16,
      elevation: 10,
    },
    previewMainPlayInner: {
      width: PREVIEW_MAIN_PLAY_INNER_SIZE,
      height: PREVIEW_MAIN_PLAY_INNER_SIZE,
      borderRadius: PREVIEW_MAIN_PLAY_INNER_SIZE / 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    previewCaptionWrap: {
      marginTop: DS.SPACING.xs,
      marginBottom: DS.SPACING.md,
    },
    previewCaptionFieldContainer: {
      minHeight: 58,
      borderRadius: DS.RADIUS.xl,
      borderWidth: DS.BORDERS.thin,
      paddingHorizontal: DS.SPACING.md,
    },
    previewCaptionInput: {
      flex: 1,
      fontSize: 16,
      paddingVertical: 10,
      marginLeft: DS.SPACING.sm,
    },
    previewCaptionCount: {
      fontSize: 13,
      fontWeight: '500',
      marginLeft: DS.SPACING.sm,
    },    
    previewDiscardButtonWrap: {
      flex: 1,
      marginRight: DS.SPACING.xs,
    },
    previewDiscardButton: {
      flex: 1,
      minHeight: 58,
      borderRadius: DS.RADIUS.xl,
      borderWidth: DS.BORDERS.thin,
      alignItems: 'center',
      justifyContent: 'center',
    },
    previewDiscardText: {
      fontSize: 16,
      fontWeight: '700',
    },
    previewUploadButtonWrap: {
      flex: 1,
      marginLeft: DS.SPACING.xs,
    },
    previewUploadButton: {
      minHeight: 58,
      borderRadius: DS.RADIUS.xl,
      alignItems: 'center',
      justifyContent: 'center',
    },
    previewUploadContent: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
    },
    previewUploadText: {
      color: '#FFFFFF',
      fontSize: 16,
      fontWeight: '700',
      letterSpacing: 0.2,
      marginLeft: DS.SPACING.sm,
    },
    previewStatusText: {
      marginTop: DS.SPACING.md,
      textAlign: 'center',
      fontSize: 13,
      fontWeight: '500',
    },
  });
