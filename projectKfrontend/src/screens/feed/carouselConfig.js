import { Dimensions } from 'react-native';

const { width: screenWidth } = Dimensions.get('window');

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export const FEED_CAROUSEL_CONFIG = Object.freeze({
  cardWidthRatio: 0.80,
  cardGap: 1,
  pagingEnabled: true,
  focusedCardScale: 1,
  sideCardScale: 0.87,
  focusedCardOpacity: 1,
  sideCardOpacity: 1,
  focusedCardTranslateY: 0,
  sideCardTranslateY: 12,
  focusedCardTranslateX: 0,
  sideCardTranslateX: 0,
  enableCardTransforms: false,
  interpolationRangeMultiplier: 1,
  animationSensitivity: 1,
  snapEnabled: true,
  snapToAlignment: 'start',
  disableIntervalMomentum: false,
  decelerationRate: 'fast',
  itemVisiblePercentThreshold: 60,
  scrollEventThrottle: 32,
});

export const createFeedCarouselMetrics = (
  width = screenWidth,
  config = FEED_CAROUSEL_CONFIG,
) => {
  const cardWidth = Math.round(width * config.cardWidthRatio);
  const snapInterval = cardWidth + config.cardGap;
  const listSidePadding = Math.max(0, Math.round((width - snapInterval) / 2));

  const sensitivity = clamp(config.animationSensitivity, 0, 1.25);
  const interpolationRange =
    snapInterval * Math.max(0.75, config.interpolationRangeMultiplier);

  const sideScaleDelta = config.focusedCardScale - config.sideCardScale;
  const sideOpacityDelta = config.focusedCardOpacity - config.sideCardOpacity;

  return Object.freeze({
    screenWidth: width,
    cardWidth,
    cardGap: config.cardGap,
    snapInterval,
    listSidePadding,
    interpolationRange,
    focusedScale: config.focusedCardScale,
    sideScale: config.focusedCardScale - sideScaleDelta * sensitivity,
    focusedOpacity: config.focusedCardOpacity,
    sideOpacity: config.focusedCardOpacity - sideOpacityDelta * sensitivity,
    focusedTranslateY: config.focusedCardTranslateY,
    sideTranslateY: config.sideCardTranslateY * sensitivity,
    focusedTranslateX: config.focusedCardTranslateX,
    sideTranslateX: config.sideCardTranslateX * sensitivity,
  });
};

export const FEED_CAROUSEL_METRICS = createFeedCarouselMetrics();
