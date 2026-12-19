import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Share,
  StyleSheet,
  View,
} from 'react-native';
import { RAvatar } from '../../components/RAvatar';
import { SkiaWaveform } from '../../components/SkiaWaveform';
import { RView } from '../../components/RView';
import { RText } from '../../components/RText';
import { RTouch } from '../../components/RTouch';
import { RIcon } from '../../components/RIcon';
import { RAnimatedView } from '../../components/RAnimatedView';
import { useTheme } from '../../../customStyles/main';
import { APP_CONFIG } from '../../../config';
import { useRelativeTimeNow } from '../../../services/time/relativeTimeClock';
import { formatDropPostedAt } from '../../../utils/dropTimestamp';

// 32 bars preserve the waveform silhouette while materially reducing per-card
// native view count in long feeds.
const WAVE_STRIP_COUNT = 32;
const WAVE_POINTER_TRACK_HEIGHT = 12;
const WAVE_TO_POINTER_GAP = 10;
const CAPTION_MARQUEE_SPEED_PX_PER_SECOND = 24;
const CAPTION_MARQUEE_GAP = 34;
const CAPTION_MARQUEE_START_DELAY_MS = 900;
const CAPTION_MARQUEE_END_DELAY_MS = 650;
const clampProgress = value => Math.max(0, Math.min(1, Number(value || 0)));

const clampPeak = value => {
  const parsed = Number(value || 0);
  if (!Number.isFinite(parsed)) {
    return 0;
  }
  return Math.max(0, Math.min(100, Math.round(parsed)));
};

const resamplePeaks = (sourcePeaks, targetCount = WAVE_STRIP_COUNT) => {
  if (!Array.isArray(sourcePeaks) || sourcePeaks.length === 0) {
    return [];
  }

  if (sourcePeaks.length === targetCount) {
    return sourcePeaks;
  }

  if (sourcePeaks.length === 1) {
    return Array.from({ length: targetCount }, () => sourcePeaks[0]);
  }

  const maxSourceIndex = sourcePeaks.length - 1;
  return Array.from({ length: targetCount }, (_, targetIndex) => {
    const mappedIndex = (targetIndex / (targetCount - 1)) * maxSourceIndex;
    const leftIndex = Math.floor(mappedIndex);
    const rightIndex = Math.min(maxSourceIndex, leftIndex + 1);
    const blend = mappedIndex - leftIndex;

    const left = clampPeak(sourcePeaks[leftIndex]);
    const right = clampPeak(sourcePeaks[rightIndex]);
    return Math.round(left + (right - left) * blend);
  });
};

const hashSeed = value => {
  const text = `${value || 'waveform-seed'}`;
  let hash = 7;
  for (let i = 0; i < text.length; i += 1) {
    hash = (hash * 31 + text.charCodeAt(i)) % 2147483647;
  }
  return hash || 1;
};

const generateFallbackWaveform = (
  seedValue,
  barsCount = WAVE_STRIP_COUNT,
) => {
  let seed = hashSeed(seedValue);
  let current = 42;
  const peaks = [];
  for (let index = 0; index < barsCount; index += 1) {
    seed = (seed * 48271) % 2147483647;
    const random0To1 = seed / 2147483647;
    const drift = (random0To1 - 0.5) * 30;
    current = Math.max(8, Math.min(100, current + drift));
    peaks.push(Math.round(current));
  }
  return peaks;
};

const APP_NAME = `${APP_CONFIG?.branding?.appName || 'Voice Drop'}`;
const DEFAULT_REACTION_EMOJIS = ['🔥', '❤️', '😂', '👏', '😮'];

const formatCount = value => {
  const parsed = Number(value || 0);

  if (parsed >= 1000000) {
    return `${(parsed / 1000000).toFixed(1)}M`;
  }

  if (parsed >= 1000) {
    return `${(parsed / 1000).toFixed(1)}K`;
  }

  return `${Math.round(parsed)}`;
};

const formatDuration = durationSeconds => {
  const safeSeconds = Math.max(0, Math.round(Number(durationSeconds || 0)));
  const minutes = Math.floor(safeSeconds / 60);
  const seconds = safeSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
};

const normalizeDistance = value => {
  const text = `${value || ''}`.trim();
  if (!text) {
    return '';
  }

  return text.toUpperCase().includes('AWAY')
    ? text.toUpperCase()
    : `${text.toUpperCase()} AWAY`;
};

const normalizeTopReactions = value => {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((entry) => {
      if (!entry || typeof entry !== 'object') {
        return null;
      }

      const emoji = `${entry?.emoji || ''}`.trim();
      const count = Number(entry?.count || 0);
      if (!emoji) {
        return null;
      }
      return {
        emoji,
        count: Number.isFinite(count) ? Math.max(0, Math.round(count)) : 0,
      };
    })
    .filter(Boolean)
    .sort((a, b) => {
      if (b.count !== a.count) {
        return b.count - a.count;
      }
      return a.emoji.localeCompare(b.emoji);
    })
    .slice(0, 5);
};

const CompactVoiceDropCardBase = ({
  item,
  cardWidth,
  isLoading = false,
  isPlaying = false,
  disabled = false,
  disabledHint = '',
  onPressPlay,
  onPressUser,
}) => {
  const theme = useTheme();
  const colors = theme?.themeColors;
  const compactThemeStyles = useMemo(
    () => createCompactThemeStyles(colors),
    [colors],
  );
  const relativeTimeNow = useRelativeTimeNow();
  const username = `${item?.user?.username || item?.username || 'unknown'}`;
  const avatarEmoji = `${item?.user?.avatar_emoji || item?.avatar_emoji || '😎'}`;
  const caption = `${
    item?.title || item?.note_title || item?.text?.caption || 'Voice drop'
  }`;
  const distance = normalizeDistance(item?.distanceLabel || item?.distance || '');
  const duration = formatDuration(
    item?.duration_seconds || item?.duration_sec || item?.audio?.durationSec || 0,
  );
  const postedAt = formatDropPostedAt(
    item?.created_at || item?.createdAt,
    relativeTimeNow,
  );
  const playDisabled = disabled || isLoading || typeof onPressPlay !== 'function';
  const handlePlay = useCallback(() => {
    if (!playDisabled) {
      onPressPlay(item);
    }
  }, [item, onPressPlay, playDisabled]);
  const handleUserPress = useCallback(() => {
    onPressUser?.(username);
  }, [onPressUser, username]);
  const canOpenProfile = typeof onPressUser === 'function';

  const cardStyle = useMemo(() => [
    styles.compactDrop,
    compactThemeStyles.card,
    Number.isFinite(cardWidth) && cardWidth > 0 ? { width: cardWidth } : null,
    disabled ? styles.compactDropDisabled : null,
  ], [cardWidth, compactThemeStyles.card, disabled]);

  return (
    <RView
      row
      itemsCenter
      style={cardStyle}
      accessibilityLabel={`Voice drop by ${username}`}
    >
      <RTouch
        onPress={handleUserPress}
        disabled={!canOpenProfile}
        accessibilityRole="button"
        accessibilityLabel={`Open ${username}'s profile`}
        style={styles.compactProfileTouch}
      >
        <RView
          center
          style={[styles.compactAvatar, compactThemeStyles.avatar]}
        >
          <RText type="T2" style={styles.compactAvatarEmoji}>{avatarEmoji}</RText>
        </RView>
      </RTouch>
      <RView flex1 style={styles.compactContent}>
        <RTouch
          onPress={handleUserPress}
          disabled={!canOpenProfile}
          accessibilityRole="button"
          accessibilityLabel={`Open ${username}'s profile`}
          style={styles.compactUsernameTouch}
        >
          <RText type="T5" color="textPrimary" weight="semibold" numberOfLines={1}>
            @{username}
          </RText>
        </RTouch>
        <RText type="T6" color="textSecondary" numberOfLines={1} style={styles.compactCaption}>
          {caption}
        </RText>
        <RView row itemsCenter style={styles.compactMetadata}>
          {postedAt ? (
            <>
              <RText type="T6" color="textLow" numberOfLines={1}>
                {postedAt}
              </RText>
              <RView
                style={[styles.compactMetadataDot, compactThemeStyles.metadataDot]}
              />
            </>
          ) : null}
          {disabledHint ? (
            <RText type="T6" color="textLow" numberOfLines={1}>
              {disabledHint}
            </RText>
          ) : (
            <>
              {distance ? (
                <>
                  <RIcon name="marker" size={13} color="stateActive" />
                  <RText
                    type="T6"
                    color="textLow"
                    numberOfLines={1}
                    style={styles.compactMetadataText}
                  >
                    {distance}
                  </RText>
                  <RView
                    style={[styles.compactMetadataDot, compactThemeStyles.metadataDot]}
                  />
                </>
              ) : null}
              <RText type="T6" color="textLow">{duration}</RText>
            </>
          )}
        </RView>
      </RView>
      <RTouch
        onPress={handlePlay}
        disabled={playDisabled}
        accessibilityRole="button"
        accessibilityLabel={`${isPlaying ? 'Pause' : 'Play'} voice drop by ${username}`}
        accessibilityState={{ disabled: playDisabled, busy: isLoading }}
        style={[
          styles.compactPlayButton,
          isPlaying ? compactThemeStyles.playButtonActive : compactThemeStyles.playButton,
          playDisabled ? styles.compactPlayButtonDisabled : null,
        ]}
      >
        {isLoading ? (
          <ActivityIndicator
            size="small"
            color={colors?.primary || '#78D6BE'}
          />
        ) : (
          <RIcon
            name={isPlaying ? 'pause' : 'play'}
            size={20}
            color="primary"
            fill
          />
        )}
      </RTouch>
    </RView>
  );
};

export const CompactVoiceDropCard = memo(CompactVoiceDropCardBase);
CompactVoiceDropCard.displayName = 'CompactVoiceDropCard';

const ExpandedCaption = ({ caption, style, animate = true }) => {
  const normalizedCaption = `${caption || ''}`.trim();
  const translateX = useRef(new Animated.Value(0)).current;
  const animationRef = useRef(null);
  const [containerWidth, setContainerWidth] = useState(0);
  const [textWidth, setTextWidth] = useState(0);
  const shouldScroll = Boolean(
    animate &&
    normalizedCaption &&
    containerWidth > 0 &&
    textWidth > containerWidth + 2
  );

  useEffect(() => {
    animationRef.current?.stop?.();
    translateX.stopAnimation();
    translateX.setValue(0);
    if (!shouldScroll) {
      return undefined;
    }

    const travelDistance = textWidth + CAPTION_MARQUEE_GAP;
    const travelDuration = Math.max(
      3200,
      Math.round(
        (travelDistance / CAPTION_MARQUEE_SPEED_PX_PER_SECOND) * 1000,
      ),
    );
    const animation = Animated.loop(
      Animated.sequence([
        Animated.delay(CAPTION_MARQUEE_START_DELAY_MS),
        Animated.timing(translateX, {
          toValue: -travelDistance,
          duration: travelDuration,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
        Animated.delay(CAPTION_MARQUEE_END_DELAY_MS),
        Animated.timing(translateX, {
          toValue: 0,
          duration: 0,
          useNativeDriver: true,
        }),
      ]),
    );
    animationRef.current = animation;
    animation.start();
    return () => {
      animation.stop();
      animationRef.current = null;
      translateX.setValue(0);
    };
  }, [normalizedCaption, shouldScroll, textWidth, translateX]);

  if (!normalizedCaption) {
    return null;
  }

  return (
    <RView
      style={[styles.expandedCaption, style]}
      accessible
      accessibilityRole="text"
      accessibilityLabel={normalizedCaption}
      onLayout={event => {
        const nextWidth = Math.ceil(event?.nativeEvent?.layout?.width || 0);
        setContainerWidth(previous => previous === nextWidth ? previous : nextWidth);
      }}
    >
      <RText
        type="T5"
        color="textHigh"
        numberOfLines={1}
        accessible={false}
        style={shouldScroll ? styles.expandedCaptionHidden : null}
      >
        {normalizedCaption}
      </RText>

      <RText
        type="T5"
        color="textHigh"
        numberOfLines={1}
        accessible={false}
        style={styles.expandedCaptionMeasure}
        onTextLayout={event => {
          const nextWidth = Math.ceil(event?.nativeEvent?.lines?.[0]?.width || 0);
          if (nextWidth > 0) {
            setTextWidth(previous => previous === nextWidth ? previous : nextWidth);
          }
        }}
      >
        {normalizedCaption}
      </RText>

      {shouldScroll ? (
        <Animated.View
          pointerEvents="none"
          style={[styles.expandedCaptionTrack, { transform: [{ translateX }] }]}
        >
          <RText type="T5" color="textHigh" numberOfLines={1} accessible={false}>
            {normalizedCaption}
          </RText>
          <RView w={CAPTION_MARQUEE_GAP} />
          <RText type="T5" color="textHigh" numberOfLines={1} accessible={false}>
            {normalizedCaption}
          </RText>
        </Animated.View>
      ) : null}
    </RView>
  );
};

const VoiceDropCardBase = ({
  item,
  index = 0,
  cardWidth,
  isFocused = false,
  isPlaying = false,
  isLoading = false,
  progress = 0,
  onPressPlay,
  onPressUser,
  onPressLike,
  onPressReact,
  onPressReactionPickerOpen,
  onPressShare,
  onPressSave,
  onPressMore,
  likePending = false,
  reactionPending = false,
  savePending = false,
  morePending = false,
  captionAutoScrollEnabled = true,
  interactionsDisabled = false,
}) => {
  const theme = useTheme();
  const colors = theme?.themeColors;
  const relativeTimeNow = useRelativeTimeNow();
  const username = item?.user?.username || item?.username || 'unknown';
  const avatarUrl = item?.user?.avatar_url || item?.avatar_url || '';
  const avatarEmoji = item?.user?.avatar_emoji || item?.avatar_emoji || '😎';
  const distanceRaw = item?.distanceLabel || item?.distance || '';
  const distanceText = normalizeDistance(distanceRaw);
  const listens = item?.engagement?.listens ?? item?.listens_n ?? 0;
  const likes = item?.like_count ?? item?.engagement?.likes ?? item?.likes ?? 0;
  const reactionCount = item?.reaction_count ?? 0;
  const topReactions = normalizeTopReactions(item?.top_reactions);
  const userReaction = `${item?.user_reaction || ''}`.trim() || null;
  const caption = item?.title || item?.note_title || item?.text?.caption || '';
  const postedAt = formatDropPostedAt(
    item?.created_at || item?.createdAt,
    relativeTimeNow,
  );
  const durationSeconds =
    Number(item?.duration_seconds || item?.duration_sec || item?.audio?.durationSec || 165) ||
    165;
  const isLiked = Boolean(item?.user_liked ?? item?.is_liked);
  const isSaved = Boolean(item?.user_saved ?? item?.is_saved);
  const likeLabel = Number(likes || 0) > 0 ? formatCount(likes) : 'Like';
  const reactionLabel = formatCount(reactionCount);
  const saveLabel = isSaved ? 'Saved' : 'Save';
  const [isReactionPickerVisible, setReactionPickerVisible] = useState(false);
  const [waveformLayoutWidth, setWaveformLayoutWidth] = useState(0);
  const reactionPickerAnim = useRef(new Animated.Value(0)).current;

  const controlsDisabled = Boolean(interactionsDisabled);
  const playIconName = isPlaying ? 'pause' : 'play';
  const canPlay = typeof onPressPlay === 'function' && !controlsDisabled && !isLoading;
  const normalizedProgress = useMemo(() => clampProgress(progress), [progress]);
  const normalizedPointerProgress = useMemo(
    () => Math.max(0, Math.min(0.995, normalizedProgress)),
    [normalizedProgress],
  );
  const waveformPeaks = useMemo(() => {
    const incoming = Array.isArray(item?.waveform_peaks)
      ? item.waveform_peaks
      : [];
    const normalized = incoming
      .map(peak => clampPeak(peak))
      .filter(peak => peak > 0);
    if (normalized.length > 0) {
      return resamplePeaks(normalized, WAVE_STRIP_COUNT);
    }
    return generateFallbackWaveform(item?._id || username, WAVE_STRIP_COUNT);
  }, [item?._id, item?.waveform_peaks, username]);

  const playedTime = normalizedProgress > 0
    ? formatDuration(durationSeconds * normalizedProgress)
    : '0:00';
  const totalTime = formatDuration(durationSeconds);
  const handlePlayPress = useCallback(() => {
    if (controlsDisabled) {
      return;
    }
    onPressPlay?.(item, index);
  }, [controlsDisabled, index, item, onPressPlay]);

  const handleUserPress = useCallback(() => {
    if (controlsDisabled) {
      return;
    }
    onPressUser?.(item?.user?.username || item?.username || '');
  }, [controlsDisabled, item?.user?.username, item?.username, onPressUser]);

  const handleLikePress = useCallback(() => {
    if (controlsDisabled || likePending) {
      return;
    }
    onPressLike?.(item, index);
  }, [controlsDisabled, index, item, likePending, onPressLike]);

  const handleReactPress = useCallback(() => {
    if (controlsDisabled || !onPressReact) {
      return;
    }
    const nextVisible = !isReactionPickerVisible;
    if (nextVisible) {
      onPressReactionPickerOpen?.(item, index);
    }
    setReactionPickerVisible(nextVisible);
  }, [controlsDisabled, index, isReactionPickerVisible, item, onPressReact, onPressReactionPickerOpen]);

  const handleReactionSelect = useCallback(
    (emoji) => {
      if (controlsDisabled || reactionPending || !emoji) {
        return;
      }
      onPressReact?.(item, index, emoji);
      setReactionPickerVisible(false);
    },
    [controlsDisabled, index, item, onPressReact, reactionPending],
  );

  const handleSharePress = useCallback(async () => {
    if (controlsDisabled) {
      return;
    }
    if (onPressShare) {
      onPressShare(item, index);
      return;
    }

    const title = `${item?.title || item?.note_title || item?.text?.caption || ''}`.trim();
    const audioUrl = `${item?.audio_url || item?.audio?.url || ''}`.trim();
    const message = [title, audioUrl].filter(Boolean).join('\n');
    if (!message) {
      return;
    }

    try {
      await Share.share({
        title: title || APP_NAME,
        message,
        url: audioUrl || undefined,
      });
    } catch (_error) {
      // Ignore dismissed share sheet and platform-specific share errors.
    }
  }, [controlsDisabled, index, item, onPressShare]);

  const handleSavePress = useCallback(() => {
    if (controlsDisabled || savePending) {
      return;
    }
    onPressSave?.(item, index);
  }, [controlsDisabled, index, item, onPressSave, savePending]);

  const handleMorePress = useCallback(() => {
    if (controlsDisabled || morePending) {
      return;
    }
    onPressMore?.(item, index);
  }, [controlsDisabled, index, item, morePending, onPressMore]);

  const reactionOptions = useMemo(() => {
    const countByEmoji = new Map();
    topReactions.forEach((entry) => {
      countByEmoji.set(entry.emoji, entry.count);
    });

    const ordered = [];
    const pushEmoji = (emoji) => {
      const normalizedEmoji = `${emoji || ''}`.trim();
      if (!normalizedEmoji || ordered.includes(normalizedEmoji)) {
        return;
      }
      ordered.push(normalizedEmoji);
    };

    if (userReaction) {
      pushEmoji(userReaction);
    }

    topReactions.forEach((entry) => {
      pushEmoji(entry.emoji);
    });

    DEFAULT_REACTION_EMOJIS.forEach(pushEmoji);

    return ordered.slice(0, 5).map((emoji) => ({
      emoji,
      count: Number(countByEmoji.get(emoji) || 0),
      selected: userReaction === emoji,
    }));
  }, [topReactions, userReaction]);

  const reactionPopupAnimatedStyle = useMemo(() => {
    return {
      opacity: reactionPickerAnim,
      transform: [
        {
          translateY: reactionPickerAnim.interpolate({
            inputRange: [0, 1],
            outputRange: [8, 0],
          }),
        },
        {
          scale: reactionPickerAnim.interpolate({
            inputRange: [0, 1],
            outputRange: [0.95, 1],
          }),
        },
      ],
    };
  }, [reactionPickerAnim]);

  useEffect(() => {
    Animated.timing(reactionPickerAnim, {
      toValue: isReactionPickerVisible ? 1 : 0,
      duration: 170,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [isReactionPickerVisible, reactionPickerAnim]);

  useEffect(() => {
    if (!isFocused && isReactionPickerVisible) {
      setReactionPickerVisible(false);
    }
  }, [isFocused, isReactionPickerVisible]);

  useEffect(() => {
    if (controlsDisabled && isReactionPickerVisible) {
      setReactionPickerVisible(false);
    }
  }, [controlsDisabled, isReactionPickerVisible]);

  useEffect(() => {
    setReactionPickerVisible(false);
  }, [item?._id]);

  const handleWaveformColumnLayout = useCallback((event) => {
    const nextWidth = Math.max(
      1,
      Math.floor(Number(event?.nativeEvent?.layout?.width) || 0),
    );
    setWaveformLayoutWidth(currentWidth => (
      currentWidth === nextWidth ? currentWidth : nextWidth
    ));
  }, []);
  const fallbackWaveformWidth = Math.max(
    1,
    (Number(cardWidth) || 320) - 122,
  );
  // Skia and the pointer must use the actual visible column width. Computing
  // this from the outer card made the canvas overflow and get clipped, which
  // caused playback progress to look ahead of the waveform.
  const waveformWidth = waveformLayoutWidth || fallbackWaveformWidth;

  const cardStyle = useMemo(() => {
    return [
      styles.card,
      controlsDisabled ? styles.cardDisabled : null,
      {
        shadowColor: colors?.shadow || '#000000',
        borderColor: colors?.borderSubtle || 'rgba(148,163,184,0.18)',
      },
      Number.isFinite(cardWidth) && cardWidth > 0 ? { width: cardWidth } : null,
    ];
  }, [cardWidth, colors?.borderSubtle, colors?.shadow, controlsDisabled]);

  return (
    <RView
      style={cardStyle}
      bg="feedCardBg"
    >
      <RView row between itemsCenter mb={'sm'}>
        <RTouch
          onPress={handleUserPress}
          active={Boolean(onPressUser) && !controlsDisabled}
          disabled={controlsDisabled}
          style={styles.userTouch}
        >
          <RView row itemsCenter>
            {avatarUrl ? (
              <RAvatar
                uri={avatarUrl}
                type="A2"
                style={[
                  styles.avatarImage,
                  { borderColor: colors?.borderAccent || colors?.primary },
                ]}
              />
            ) : (
                <RText type="T1" style={styles.avatarEmoji}>{avatarEmoji}</RText>
              )}

            <RView gap={'xs'} style={styles.nameColumn}>
              <RText type="T5" color="textMedium" weight='semibold' numberOfLines={1}>
                @{username}
              </RText>
              <RView row gap={'sm'}>
                {!!postedAt && (
                  <RText type="T5" color="textLow" numberOfLines={1}>
                    {postedAt}
                  </RText>
                )}
                {!!distanceText && (
                  <RView row gap={'xs'} itemsCenter>
                    <RIcon 
                      name='marker'
                      size={15}
                      color="stateActive"
                    />
                    <RText
                      type="T5"
                      color="stateActive"
                      weight="semibold"
                      style={styles.distanceText}
                      numberOfLines={1}
                    >
                      {`${distanceText}`}
                    </RText>
                  </RView>
                )}
                <RView row itemsCenter gap={'xs'}>
                  <RIcon name="listens" size={15} color="stateActive" />
                  <RText type="T5" color="primary" weight="semibold">
                    {formatCount(listens)}
                  </RText>
                </RView>          
              </RView>
            </RView>
          </RView>
        </RTouch>
        <RTouch
          onPress={handleMorePress}
          active={Boolean(onPressMore) && !controlsDisabled}
          disabled={!onPressMore || morePending || controlsDisabled}
          style={styles.actionTouch}
        >
          <RView center style={[styles.actionIconWrap]}>
            <RIcon name="more-circle" size={20} color="iconHigh" />
          </RView>          
        </RTouch>
      </RView>
      <RView row itemsCenter style={styles.wavePlayerRow}>
        <RView
          style={styles.waveContentColumn}
          onLayout={handleWaveformColumnLayout}
        >
          <ExpandedCaption
            caption={caption}
            style={styles.captionGap}
            animate={captionAutoScrollEnabled}
          />
          <RView style={[styles.waveWrap, styles.waveWrapFocused]}>
            <SkiaWaveform
              peaks={waveformPeaks}
              progress={isFocused ? normalizedProgress : 0}
              width={waveformWidth}
              height={44}
              playedColor={colors?.audioWave || colors?.primary || '#78D6BE'}
              trackColor={colors?.audioWaveTrack || '#2A3142'}
            />
            <View
              style={[
                styles.wavePointerDot,
                {
                  left: `${normalizedPointerProgress * 100}%`,
                  borderColor: colors?.feedCardBg || colors?.bgCard || '#0F1526',
                  backgroundColor: colors?.primary || '#78D6BE',
                },
                isFocused ? styles.wavePointerDotFocused : null,
              ]}
            />
            <RView style={styles.wavePointerTrack}>            
              <RView row between itemsCenter style={styles.timelineRow}>
                <RText type="T5" color="textLow">
                  {playedTime}
                </RText>
                <RText type="T5" color="textLow">
                  {totalTime}
                </RText>
              </RView>
            </RView>
          </RView>
        </RView>        

        <RView center style={styles.playControlColumn}>
          <RTouch
            onPress={handlePlayPress}
            active={canPlay}
            style={styles.playActionTouch}
            disabled={!canPlay}
            enableSpring            
          >
            {
              isLoading ? (
                <RView center style={styles.playActionInner} borderColor={'primary'} border={'thick'}>
                  <ActivityIndicator
                    size="small"
                    color={colors?.primary || '#78D6BE'}
                  />
                </RView>
              ) : isPlaying ? (
                <RView center style={styles.playActionInner} borderColor={'primary'} border={'thick'}>
                  <RIcon name={playIconName} size={22} color={'primary'} fill />
                </RView>
              ):(
                <RView center style={styles.playActionInner} bg={'primary'} borderColor={'primary'} border={'thick'}>
                  <RIcon name={playIconName} size={22} color={'bgMain'} fill />
                </RView>
              )
            }
          </RTouch>
          {/* <RText type="T5" color={canPlay ? 'textHigh' : 'textLow'} style={styles.playControlLabel}>
            {isPlaying ? 'Pause' : 'Play'}
          </RText> */}
        </RView>
      </RView>      

      <RView row items="end" between style={styles.bottomActions}>
        <RTouch
          onPress={handleLikePress}
          active={Boolean(onPressLike) && !controlsDisabled}
          disabled={likePending || controlsDisabled}
          style={styles.actionTouch}
        >
          <RView center style={styles.actionIconWrap}>
            <RIcon
              name={isLiked ? 'liked' : 'like'}
              size={20}
              color={isLiked ? 'like' : 'iconHigh'}
              fill={isLiked}
            />
          </RView>
          <RText type="T5" color="textHigh" style={styles.actionLabel}>
            {likeLabel}
          </RText>
        </RTouch>

        <RView style={styles.reactionActionWrap}>
          {isReactionPickerVisible && (
            <Animated.View style={[styles.reactionPopup, reactionPopupAnimatedStyle]}>
              <RAnimatedView duration={140}>
                <RView row itemsCenter style={styles.reactionPopupInner}>
                  {reactionOptions.map((entry) => (
                    <RTouch
                      key={`reaction-${item?._id || index}-${entry.emoji}`}
                      onPress={() => handleReactionSelect(entry.emoji)}
                      active
                      disabled={reactionPending || controlsDisabled}
                      style={styles.reactionEmojiTouch}
                    >
                      <RView
                        center
                        style={[
                          styles.reactionEmojiBubble,
                          entry.selected ? styles.reactionEmojiBubbleSelected : null,
                          reactionPending ? styles.reactionEmojiBubbleDisabled : null,
                        ]}
                      >
                        <RText type="T2" style={styles.reactionEmojiText}>
                          {entry.emoji}
                        </RText>
                        <RText type="T5" color="textLow" style={styles.reactionEmojiCount}>
                          {entry.count > 0 ? formatCount(entry.count) : '0'}
                        </RText>
                      </RView>
                    </RTouch>
                  ))}
                </RView>
              </RAnimatedView>
            </Animated.View>
          )}
          <RTouch
            onPress={handleReactPress}
            active={Boolean(onPressReact) && !controlsDisabled}
            disabled={!onPressReact || controlsDisabled}
            style={styles.actionTouch}
          >
            <RView center style={styles.actionIconWrap}>
              {userReaction ? (
                <RText type="T3_M" style={styles.reactGlyph}>
                  {userReaction}
                </RText>
              ) : (
                <RIcon name="smile" size={20} color="iconHigh" />
              )}
            </RView>
            <RText type="T5" color="textHigh" style={styles.actionLabel}>
              {reactionLabel}
            </RText>
          </RTouch>
        </RView>

        <RTouch onPress={handleSharePress} active={!controlsDisabled} disabled={controlsDisabled} style={styles.actionTouch}>
          <RView center style={styles.actionIconWrap}>
            <RIcon name="share" size={20} color="iconHigh" />
          </RView>
          <RText type="T5" color="textHigh" style={styles.actionLabel}>
            Share
          </RText>
        </RTouch>

        <RTouch
          onPress={handleSavePress}
          active={Boolean(onPressSave) && !controlsDisabled}
          disabled={!onPressSave || savePending || controlsDisabled}
          style={styles.actionTouch}
        >
          <RView center style={styles.actionIconWrap}>
            <RIcon name={isSaved ? 'saved' : 'save'} size={20} color={isSaved ? 'stateActive' : 'iconHigh'} />
          </RView>
          <RText type="T5" color="textHigh" style={styles.actionLabel}>
            {savePending ? '...' : saveLabel}
          </RText>
        </RTouch>        
      </RView>
    </RView>
  );
};

const areWaveformArraysEqual = (first, second) => {
  if (first === second) {
    return true;
  }

  if (!Array.isArray(first) || !Array.isArray(second)) {
    return false;
  }

  if (first.length !== second.length) {
    return false;
  }

  for (let i = 0; i < first.length; i += 1) {
    if (first[i] !== second[i]) {
      return false;
    }
  }

  return true;
};

const areTopReactionsEqual = (first, second) => {
  const normalizedFirst = normalizeTopReactions(first);
  const normalizedSecond = normalizeTopReactions(second);
  if (normalizedFirst.length !== normalizedSecond.length) {
    return false;
  }

  for (let index = 0; index < normalizedFirst.length; index += 1) {
    if (normalizedFirst[index].emoji !== normalizedSecond[index].emoji) {
      return false;
    }
    if (normalizedFirst[index].count !== normalizedSecond[index].count) {
      return false;
    }
  }
  return true;
};

const areDropItemsEqual = (previousItem, nextItem) => {
  if (previousItem === nextItem) {
    return true;
  }

  if (!previousItem || !nextItem) {
    return false;
  }

  return (
    `${previousItem?._id || ''}` === `${nextItem?._id || ''}` &&
    `${previousItem?.audio_url || ''}` === `${nextItem?.audio_url || ''}` &&
    `${previousItem?.title || previousItem?.note_title || previousItem?.text?.caption || ''}` ===
      `${nextItem?.title || nextItem?.note_title || nextItem?.text?.caption || ''}` &&
    `${previousItem?.distanceLabel || previousItem?.distance || ''}` ===
      `${nextItem?.distanceLabel || nextItem?.distance || ''}` &&
    Number(previousItem?.engagement?.listens ?? previousItem?.listens_n ?? 0) ===
      Number(nextItem?.engagement?.listens ?? nextItem?.listens_n ?? 0) &&
    Number(previousItem?.engagement?.likes ?? previousItem?.likes ?? 0) ===
      Number(nextItem?.engagement?.likes ?? nextItem?.likes ?? 0) &&
    Number(previousItem?.reaction_count ?? 0) === Number(nextItem?.reaction_count ?? 0) &&
    `${previousItem?.user_reaction || ''}` === `${nextItem?.user_reaction || ''}` &&
    Boolean(previousItem?.user_saved ?? previousItem?.is_saved) ===
      Boolean(nextItem?.user_saved ?? nextItem?.is_saved) &&
    areTopReactionsEqual(previousItem?.top_reactions, nextItem?.top_reactions) &&
    Number(
      previousItem?.duration_seconds ||
        previousItem?.duration_sec ||
        previousItem?.audio?.durationSec ||
        0,
    ) ===
      Number(
        nextItem?.duration_seconds ||
          nextItem?.duration_sec ||
          nextItem?.audio?.durationSec ||
          0,
      ) &&
    `${previousItem?.user?.username || previousItem?.username || ''}` ===
      `${nextItem?.user?.username || nextItem?.username || ''}` &&
    `${previousItem?.user?.avatar_url || previousItem?.avatar_url || ''}` ===
      `${nextItem?.user?.avatar_url || nextItem?.avatar_url || ''}` &&
    `${previousItem?.user?.avatar_emoji || previousItem?.avatar_emoji || ''}` ===
      `${nextItem?.user?.avatar_emoji || nextItem?.avatar_emoji || ''}` &&
    areWaveformArraysEqual(previousItem?.waveform_peaks, nextItem?.waveform_peaks)
  );
};

const areVoiceDropCardPropsEqual = (previousProps, nextProps) => {
  const progressDelta = Math.abs(
    Number(previousProps.progress || 0) - Number(nextProps.progress || 0),
  );

  return (
    previousProps.isFocused === nextProps.isFocused &&
    previousProps.isPlaying === nextProps.isPlaying &&
    previousProps.isLoading === nextProps.isLoading &&
    progressDelta < 0.001 &&
    previousProps.cardWidth === nextProps.cardWidth &&
    previousProps.onPressPlay === nextProps.onPressPlay &&
    previousProps.onPressUser === nextProps.onPressUser &&
    previousProps.onPressLike === nextProps.onPressLike &&
    previousProps.onPressReact === nextProps.onPressReact &&
    previousProps.onPressReactionPickerOpen === nextProps.onPressReactionPickerOpen &&
    previousProps.onPressShare === nextProps.onPressShare &&
    previousProps.onPressSave === nextProps.onPressSave &&
    previousProps.onPressMore === nextProps.onPressMore &&
    previousProps.likePending === nextProps.likePending &&
    previousProps.reactionPending === nextProps.reactionPending &&
    previousProps.savePending === nextProps.savePending &&
    previousProps.morePending === nextProps.morePending &&
    previousProps.captionAutoScrollEnabled === nextProps.captionAutoScrollEnabled &&
    previousProps.interactionsDisabled === nextProps.interactionsDisabled &&
    areDropItemsEqual(previousProps.item, nextProps.item)
  );
};

export const VoiceDropCard = memo(VoiceDropCardBase, areVoiceDropCardPropsEqual);
VoiceDropCard.displayName = 'VoiceDropCard';

const createCompactThemeStyles = (colors = {}) => StyleSheet.create({
  card: {
    borderColor: colors.borderSubtle || 'rgba(255,255,255,0.1)',
    backgroundColor: colors.feedCardBg || colors.bgCard || '#0F1526',
  },
  avatar: {
    backgroundColor: colors.surfaceInteractiveMuted || '#19223A',
  },
  metadataDot: {
    backgroundColor: colors.textLow || 'rgba(255,255,255,0.45)',
  },
  playButton: {
    borderColor: colors.primary || '#78D6BE',
    backgroundColor: colors.surfaceElevated || '#151E28',
  },
  playButtonActive: {
    borderColor: colors.primary || '#78D6BE',
    backgroundColor: colors.primarySoft || 'rgba(120,214,190,0.14)',
  },
});

const styles = StyleSheet.create({
  compactDrop: {
    width: '100%',
    minHeight: 86,
    paddingHorizontal: 18,
    paddingVertical: 15,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
  },
  compactDropDisabled: {
    opacity: 0.62,
  },
  compactAvatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
  },
  compactAvatarEmoji: {
    fontSize: 28,
  },
  compactProfileTouch: {
    borderRadius: 23,
  },
  compactUsernameTouch: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
  },
  compactContent: {
    minWidth: 0,
    marginLeft: 12,
    marginRight: 10,
  },
  compactCaption: {
    marginTop: 2,
  },
  compactMetadata: {
    minHeight: 17,
    marginTop: 4,
  },
  compactMetadataText: {
    maxWidth: '62%',
    marginLeft: 4,
  },
  compactMetadataDot: {
    width: 3,
    height: 3,
    marginHorizontal: 7,
    borderRadius: 1.5,
  },
  compactPlayButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
  },
  compactPlayButtonDisabled: {
    opacity: 0.65,
  },
  avatarEmoji: {
    fontSize: 40,
  },
  card: {
    borderRadius: 22,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 10,
    borderWidth: 1,
    shadowOpacity: 0.16,
    shadowRadius: 9,
    elevation: 3,
  },
  cardDisabled: {
    opacity: 0.58,
  },
  userTouch: {
    flex: 1,
    marginRight: 8,
  },
  avatarImage: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
  },
  avatarFallback: {
    width: 34,
    height: 34,
    borderRadius: 17,
  },
  avatarFallbackEmoji: {
    fontSize: 40,
  },
  nameColumn: {
    flex: 1,
    minWidth: 0,
    maxWidth: '100%',
    marginLeft: 8,
  },
  distanceText: {
    marginTop: 2,
    letterSpacing: 0.3,
  },
  captionGap: {
    marginTop: 4,
    marginBottom: 2,
  },
  waveContentColumn: {
    flex: 1,
    minWidth: 0,
  },
  waveWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    maxWidth: '100%',
    justifyContent: 'space-between',
    marginTop: 10,
    minHeight: 22,
    paddingBottom: WAVE_POINTER_TRACK_HEIGHT + WAVE_TO_POINTER_GAP,
    position: 'relative',
  },
  waveWrapFocused: {
    marginTop: 11,
  },
  wavePlayerRow: {
    marginTop: 2,
  },
  playControlColumn: {
    marginLeft: 12,
    minWidth: 80,
  },
  waveBar: {
    width: 2,
    borderRadius: 3,
  },
  wavePointerTrack: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,    
    justifyContent: 'center',
  },
  wavePointerLine: {
    height: 2,
    borderRadius: 2,
    width: '100%',
    opacity: 0.68,
  },
  wavePointerDot: {
    position: 'absolute',
    top: '50%',
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1.5,
    transform: [{ translateX: -5 }, { translateY: -5 }],
  },
  wavePointerDotFocused: {
    
    width: 11,
    height: 11,
    borderRadius: 5.5,
    transform: [{ translateX: -5.5 }, { translateY: -5.5 }],
  },
  timelineRow: {
    marginTop: 8,
  },
  bottomActions: {
    marginTop: 10,
    width: '100%',
    paddingHorizontal: 2,
    position: 'relative',
  },
  actionIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 100,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(165,150,212,0.46)',
    backgroundColor: 'rgba(11,17,42,0.45)',
    marginBottom: 5,
  },
  actionTouch: {
    alignItems: 'center',
    paddingVertical: 2,
  },
  actionLabel: {
    minWidth: 40,
    textAlign: 'center',
  },
  reactGlyph: {
    width: 20,
    height: 20,
    fontSize: 17,
    lineHeight: 20,
    textAlign: 'center',
  },
  playActionTouch: {
    alignItems: 'center',
  },
  playActionInner: {
    width: 66,
    height: 66,
    borderRadius: 33,
  },
  playControlLabel: {
    marginTop: 6,
    textAlign: 'center',
    minWidth: 56,
  },
  reactionActionWrap: {
    alignItems: 'center',
    position: 'relative',
  },
  reactionPopup: {
    position: 'absolute',
    bottom: 48,
    zIndex: 8,
  },
  reactionPopupInner: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(164,139,235,0.38)',
    backgroundColor: 'rgba(5,10,26,0.96)',
    paddingHorizontal: 8,
    paddingVertical: 7,
    gap: 4,
  },
  reactionEmojiTouch: {
    minWidth: 42,
  },
  reactionEmojiBubble: {
    borderRadius: 10,
    paddingHorizontal: 5,
    paddingVertical: 3,
  },
  reactionEmojiBubbleSelected: {
    backgroundColor: 'rgba(132,96,234,0.32)',
  },
  reactionEmojiBubbleDisabled: {
    opacity: 0.72,
  },
  reactionEmojiText: {
    textAlign: 'center',
    marginBottom: 1,
  },
  reactionEmojiCount: {
    textAlign: 'center',
  },
  playButtonGradient: {
    borderRadius: 200,
  },
  playButtonGradientDisabled: {
    opacity: 0.55,
  },
  expandedCaption: {
    width: '100%',
    maxWidth: '100%',
    minHeight: 18,
    overflow: 'hidden',
    position: 'relative',
    justifyContent: 'center',
  },
  expandedCaptionHidden: {
    opacity: 0,
  },
  expandedCaptionMeasure: {
    position: 'absolute',
    left: -10000,
    width: 10000,
    opacity: 0,
  },
  expandedCaptionTrack: {
    position: 'absolute',
    left: 0,
    top: 0,
    flexDirection: 'row',
    alignItems: 'center',
  },
});
