import React from 'react';
import { Dimensions, StyleSheet, Text, View } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';

const { width, height } = Dimensions.get('window');

const BASE_WIDTH = 390;
const BASE_HEIGHT = 844;

const sx = (value) => (value / BASE_WIDTH) * width;
const sy = (value) => (value / BASE_HEIGHT) * height;

const mapLabels = [
  { text: 'Wintrust\nArena', x: 68, y: 118 },
  { text: 'Grant Park', x: 263, y: 148 },
  { text: 'McCormick\nPlace', x: 224, y: 256 },
  { text: 'E 25th St', x: 70, y: 332 },
  { text: 'S State St', x: 18, y: 418, rotate: '-90deg' },
  { text: 'S Indiana Ave', x: 124, y: 472, rotate: '-90deg' },
  { text: 'Fort Dearborn Dr', x: 312, y: 345, rotate: '70deg' },
];

const glowPoints = [
  { x: 38, y: 145 }, { x: 22, y: 295 }, { x: 327, y: 186 }, { x: 342, y: 332 }, { x: 323, y: 415 },
  { x: 57, y: 439 }, { x: 277, y: 539 }, { x: 29, y: 582 }, { x: 220, y: 648 }, { x: 334, y: 631 },
];

const markers = [
  { id: '2', x: 52, y: 218, size: 68, color: '#7b34ff' },
  { id: '3', x: 194, y: 173, size: 72, color: '#6c2fff' },
  { id: '7', x: 264, y: 320, size: 70, color: '#7f3cff' },
  { id: '1', x: 190, y: 397, size: 74, color: '#2f9eff' },
  { id: '4', x: 72, y: 518, size: 66, color: '#7d32ff' },
  { id: '2', x: 285, y: 486, size: 66, color: '#7a2dff' },
  { id: '5', x: 180, y: 579, size: 66, color: '#6f22ff' },
];

const waveformBars = [3, 4, 5, 8, 6, 9, 10, 12, 9, 7, 6, 8, 9, 11, 8, 6, 5, 4, 3, 4, 5, 7, 6, 5, 4];

function Equalizer() {
  return (
    <View style={styles.eqWrap}>
      {[4, 10, 6, 12, 8].map((h, idx) => (
        <View key={idx} style={[styles.eqBar, { height: sy(h) }]} />
      ))}
    </View>
  );
}

function Marker({ item }) {
  const ringSize = sx(item.size);
  const coreSize = sx(16);

  return (
    <View style={[styles.markerRoot, { left: sx(item.x), top: sy(item.y) }]}>
      <View
        style={[
          styles.markerRingOuter,
          {
            width: ringSize,
            height: ringSize,
            borderColor: item.color,
            marginLeft: -ringSize / 2,
            marginTop: -ringSize / 2,
          },
        ]}
      />
      <View
        style={[
          styles.markerRingMid,
          {
            width: ringSize * 0.68,
            height: ringSize * 0.68,
            borderColor: item.color,
            marginLeft: -(ringSize * 0.68) / 2,
            marginTop: -(ringSize * 0.68) / 2,
          },
        ]}
      />
      <View
        style={[
          styles.markerGlow,
          {
            width: ringSize * 0.35,
            height: ringSize * 0.35,
            backgroundColor: item.color,
            marginLeft: -(ringSize * 0.35) / 2,
            marginTop: -(ringSize * 0.35) / 2,
          },
        ]}
      />
      <View
        style={[
          styles.markerCore,
          {
            width: coreSize,
            height: coreSize,
            marginLeft: -coreSize / 2,
            marginTop: -coreSize / 2,
          },
          item.color === '#2f9eff' ? styles.markerCoreBlue : styles.markerCorePurple,
        ]}
      />
      <View style={[styles.markerTag, { left: -sx(9), top: -sy(38) }]}>
        <Text style={styles.markerTagText}>{item.id}</Text>
      </View>
    </View>
  );
}

function SideCard({ align, title, handle, distance, likes, comments }) {
  return (
    <LinearGradient
      colors={['#0f1534', '#0b0f26']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[
        styles.sideCard,
        align === 'left' ? styles.leftCard : styles.rightCard,
      ]}
    >
      <View style={styles.sideCardHeader}>
        <Text style={styles.sideEmoji}>{align === 'left' ? '🥺' : '☺️'}</Text>
        <View>
          <Text style={styles.sideTitle} numberOfLines={1}>{title}</Text>
          <Text style={styles.sideHandle} numberOfLines={1}>{handle}</Text>
        </View>
      </View>
      <Text style={styles.sideDistance}>{distance}</Text>
      <View style={styles.sideStats}>
        <Text style={styles.sideStatLine}>● {likes}</Text>
        <Text style={styles.sideStatLine}>♥ {comments}</Text>
      </View>
      <View style={styles.sideWaveRow}>
        {waveformBars.slice(0, 11).map((bar, idx) => (
          <View key={idx} style={[styles.sideWaveBar, { height: sy(Math.max(4, bar - 1)) }]} />
        ))}
      </View>
      <View style={styles.sideBottomActions}>
        <Text style={styles.sideActionText}>♥</Text>
        <View style={styles.sidePlayBtn}>
          <Text style={styles.sidePlayText}>▶</Text>
        </View>
      </View>
    </LinearGradient>
  );
}

function MainCard() {
  return (
    <LinearGradient
      colors={['#14193d', '#090d23']}
      start={{ x: 0.1, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.mainCard}
    >
      <View style={styles.mainHeaderRow}>
        <View style={styles.userRow}>
          <LinearGradient colors={['#ffda5f', '#d8961a']} style={styles.mainAvatar}>
            <Text style={styles.mainAvatarText}>😎</Text>
          </LinearGradient>
          <View>
            <Text style={styles.mainTitle}>Summer Vibes</Text>
            <Text style={styles.mainHandle}>@alex_waves</Text>
            <Text style={styles.mainDistance}>● 450M AWAY</Text>
          </View>
        </View>
        <View>
          <Text style={styles.mainStat}>◉ 1.2K</Text>
          <Text style={styles.mainStat}>♥ 428</Text>
        </View>
      </View>

      <View style={styles.mainWaveRow}>
        {waveformBars.map((bar, idx) => (
          <View key={idx} style={[styles.mainWaveBar, { height: sy(bar + 2) }]} />
        ))}
      </View>

      <View style={styles.timeRow}>
        <Text style={styles.timeText}>0:28</Text>
        <Text style={styles.timeText}>2:45</Text>
      </View>

      <View style={styles.mainBottomRow}>
        <View style={styles.heartCircle}>
          <Text style={styles.heartText}>♥</Text>
        </View>
        <LinearGradient colors={['#7f63ff', '#4d2de4']} style={styles.playButton}>
          <Text style={styles.playButtonText}>▶  PLAY</Text>
        </LinearGradient>
      </View>
    </LinearGradient>
  );
}

export default function NewFeed() {
  return (
    <View style={styles.screen}>
      <LinearGradient
        colors={['#05091d', '#02061a', '#050c22']}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.95, y: 1 }}
        style={StyleSheet.absoluteFill}
      />

      <View style={styles.mapLayer}>
        {Array.from({ length: 8 }).map((_, idx) => (
          <View key={`v-${idx}`} style={[styles.vRoad, { left: sx(20 + idx * 45) }]} />
        ))}
        {Array.from({ length: 11 }).map((_, idx) => (
          <View key={`h-${idx}`} style={[styles.hRoad, { top: sy(80 + idx * 62) }]} />
        ))}
        <LinearGradient
          colors={['rgba(20,230,255,0.25)', 'rgba(35,190,255,0.02)']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.coastlineGlow}
        />
      </View>

      {glowPoints.map((point, idx) => (
        <View key={`dot-${idx}`} style={[styles.glowDot, { left: sx(point.x), top: sy(point.y) }]} />
      ))}

      {markers.map((item) => (
        <Marker key={`${item.id}-${item.x}-${item.y}`} item={item} />
      ))}

      {mapLabels.map((label, idx) => (
        <Text
          key={`${label.text}-${idx}`}
          style={[
            styles.mapLabel,
            {
              left: sx(label.x),
              top: sy(label.y),
              transform: label.rotate ? [{ rotate: label.rotate }] : undefined,
            },
          ]}
        >
          {label.text}
        </Text>
      ))}

      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <View style={styles.statusRow}>
          <Text style={styles.timeNow}>9:41</Text>
          <View style={styles.statusRight}>
            <View style={styles.signalBars}>
              <View style={[styles.signalBar, { height: sy(4) }]} />
              <View style={[styles.signalBar, { height: sy(7) }]} />
              <View style={[styles.signalBar, { height: sy(10) }]} />
            </View>
            <Text style={styles.statusGlyph}>◔</Text>
            <View style={styles.battery}><View style={styles.batteryFill} /></View>
          </View>
        </View>

        <View style={styles.headerControls}>
          <LinearGradient colors={['#1a1142', '#0d0d23']} style={styles.iconButton}>
            <Text style={styles.avatarEmoji}>😎</Text>
          </LinearGradient>
          <View style={styles.brandBlock}>
            <Equalizer />
            <Text style={styles.brandText}>VOICE DROP</Text>
            <Equalizer />
          </View>
          <LinearGradient colors={['#1a1142', '#0d0d23']} style={styles.iconButton}>
            <Text style={styles.iconGlyph}>⚙</Text>
          </LinearGradient>
        </View>

        <View style={styles.rightControls}>
          <LinearGradient colors={['#191337', '#0d0d23']} style={styles.midButton}>
            <Text style={styles.iconGlyph}>◎</Text>
          </LinearGradient>
          <LinearGradient colors={['#191337', '#0d0d23']} style={styles.midButton}>
            <Text style={styles.iconGlyph}>↻</Text>
          </LinearGradient>
        </View>

        <LinearGradient colors={['#7d4dff', '#5630dc']} style={styles.micOuter}>
          <LinearGradient colors={['#6f43f2', '#4f2ac9']} style={styles.micInner}>
            <Text style={styles.micGlyph}>🎤</Text>
          </LinearGradient>
        </LinearGradient>

        <View style={styles.cardsWrap}>
          <SideCard
            align="left"
            title="City Lights"
            handle="@nightexplorer"
            distance="● 650M AWAY"
            likes="856"
            comments="246"
          />
          <MainCard />
          <SideCard
            align="right"
            title="Late Night Thoughts"
            handle="@deepthinker"
            distance="● 780M AWAY"
            likes="965"
            comments="312"
          />
        </View>

        <View style={styles.homeIndicator} />
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#040918',
  },
  safeArea: {
    flex: 1,
  },
  mapLayer: {
    ...StyleSheet.absoluteFillObject,
    opacity: 0.88,
  },
  vRoad: {
    position: 'absolute',
    top: sy(60),
    bottom: sy(180),
    width: sx(1),
    backgroundColor: 'rgba(130,170,255,0.13)',
  },
  hRoad: {
    position: 'absolute',
    left: sx(10),
    right: sx(18),
    height: sy(1),
    backgroundColor: 'rgba(130,170,255,0.11)',
  },
  coastlineGlow: {
    position: 'absolute',
    right: -sx(12),
    top: sy(80),
    width: sx(92),
    height: sy(615),
    borderTopLeftRadius: sx(70),
    borderBottomLeftRadius: sx(80),
    transform: [{ rotate: '-1.5deg' }],
  },
  glowDot: {
    position: 'absolute',
    width: sx(8),
    height: sx(8),
    borderRadius: sx(4),
    backgroundColor: '#945bff',
    shadowColor: '#7d40ff',
    shadowOpacity: 0.95,
    shadowRadius: sx(8),
    shadowOffset: { width: 0, height: 0 },
  },
  mapLabel: {
    position: 'absolute',
    color: 'rgba(180,210,255,0.65)',
    fontSize: sx(12),
    fontWeight: '600',
    lineHeight: sy(14),
    textShadowColor: 'rgba(0, 0, 0, 0.6)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  markerRoot: {
    position: 'absolute',
    width: 0,
    height: 0,
  },
  markerRingOuter: {
    position: 'absolute',
    borderWidth: sx(1.6),
    borderRadius: 999,
    opacity: 0.5,
  },
  markerRingMid: {
    position: 'absolute',
    borderWidth: sx(1.2),
    borderRadius: 999,
    opacity: 0.62,
  },
  markerGlow: {
    position: 'absolute',
    borderRadius: 999,
    opacity: 0.2,
    shadowColor: '#7e43ff',
    shadowOpacity: 0.9,
    shadowRadius: sx(22),
    shadowOffset: { width: 0, height: 0 },
  },
  markerCore: {
    position: 'absolute',
    borderRadius: 999,
    shadowColor: '#8a58ff',
    shadowOpacity: 0.95,
    shadowRadius: sx(12),
    shadowOffset: { width: 0, height: 0 },
  },
  markerCoreBlue: {
    backgroundColor: '#67bdff',
  },
  markerCorePurple: {
    backgroundColor: '#b079ff',
  },
  markerTag: {
    position: 'absolute',
    minWidth: sx(18),
    height: sy(18),
    borderRadius: sx(9),
    backgroundColor: '#27195e',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: sx(4),
    borderWidth: 1,
    borderColor: 'rgba(180,130,255,0.8)',
  },
  markerTagText: {
    color: '#d8c0ff',
    fontSize: sx(11),
    fontWeight: '700',
  },
  statusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: sy(2),
    paddingHorizontal: sx(18),
  },
  timeNow: {
    color: '#ffffff',
    fontSize: sx(19),
    fontWeight: '700',
  },
  statusRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: sx(7),
  },
  signalBars: {
    flexDirection: 'row',
    gap: sx(2),
    alignItems: 'flex-end',
  },
  signalBar: {
    width: sx(3),
    backgroundColor: '#ffffff',
    borderRadius: 1,
  },
  statusGlyph: {
    color: '#ffffff',
    fontSize: sx(11),
  },
  battery: {
    width: sx(23),
    height: sy(11),
    borderRadius: 3,
    borderWidth: 1.2,
    borderColor: '#ffffff',
    padding: 1,
  },
  batteryFill: {
    flex: 1,
    borderRadius: 2,
    backgroundColor: '#ffffff',
  },
  headerControls: {
    marginTop: sy(16),
    paddingHorizontal: sx(16),
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  iconButton: {
    width: sx(46),
    height: sx(46),
    borderRadius: sx(23),
    borderWidth: 1.4,
    borderColor: '#6e47ff',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#6f35ff',
    shadowOpacity: 0.75,
    shadowRadius: sx(12),
    shadowOffset: { width: 0, height: 0 },
  },
  avatarEmoji: {
    fontSize: sx(22),
  },
  iconGlyph: {
    fontSize: sx(23),
    color: '#ffffff',
  },
  brandBlock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: sx(10),
  },
  eqWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: sx(2),
    opacity: 0.92,
  },
  eqBar: {
    width: sx(2.2),
    borderRadius: 2,
    backgroundColor: '#8a4dff',
  },
  brandText: {
    color: '#f1f4ff',
    fontWeight: '700',
    letterSpacing: sx(2.2),
    fontSize: sx(14),
  },
  rightControls: {
    position: 'absolute',
    right: sx(16),
    top: sy(380),
    gap: sy(12),
  },
  midButton: {
    width: sx(55),
    height: sx(55),
    borderRadius: sx(27.5),
    borderWidth: 1.3,
    borderColor: 'rgba(173,129,255,0.7)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#7038ff',
    shadowOpacity: 0.45,
    shadowRadius: sx(10),
    shadowOffset: { width: 0, height: 4 },
  },
  micOuter: {
    position: 'absolute',
    left: '50%',
    bottom: sy(230),
    width: sx(84),
    height: sx(84),
    marginLeft: -sx(42),
    borderRadius: sx(42),
    padding: sx(4),
    shadowColor: '#7742ff',
    shadowOpacity: 0.85,
    shadowRadius: sx(18),
    shadowOffset: { width: 0, height: 0 },
  },
  micInner: {
    flex: 1,
    borderRadius: sx(38),
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.2,
    borderColor: 'rgba(220,210,255,0.55)',
  },
  micGlyph: {
    fontSize: sx(30),
  },
  cardsWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: sy(24),
    height: sy(220),
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  mainCard: {
    width: sx(264),
    height: sy(194),
    borderRadius: sx(22),
    borderWidth: 1,
    borderColor: 'rgba(122,125,194,0.45)',
    paddingHorizontal: sx(14),
    paddingVertical: sy(12),
    shadowColor: '#121635',
    shadowOpacity: 0.5,
    shadowRadius: sx(10),
    shadowOffset: { width: 0, height: 3 },
    zIndex: 5,
  },
  mainHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: sx(10),
  },
  mainAvatar: {
    width: sx(42),
    height: sx(42),
    borderRadius: sx(21),
    borderWidth: 1.1,
    borderColor: '#f1cc66',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mainAvatarText: {
    fontSize: sx(24),
  },
  mainTitle: {
    color: '#ffffff',
    fontSize: sx(20),
    fontWeight: '700',
  },
  mainHandle: {
    marginTop: sy(2),
    color: 'rgba(198,201,243,0.78)',
    fontSize: sx(11.5),
    fontWeight: '600',
  },
  mainDistance: {
    marginTop: sy(2),
    color: '#8a55ff',
    fontSize: sx(11),
    fontWeight: '700',
  },
  mainStat: {
    color: '#cad7ff',
    fontSize: sx(12),
    fontWeight: '700',
    marginBottom: sy(5),
    textAlign: 'right',
  },
  mainWaveRow: {
    marginTop: sy(13),
    height: sy(24),
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  mainWaveBar: {
    width: sx(4.2),
    borderRadius: sx(2.1),
    backgroundColor: '#8a50ff',
  },
  timeRow: {
    marginTop: sy(8),
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  timeText: {
    color: 'rgba(206,215,255,0.72)',
    fontSize: sx(11.5),
    fontWeight: '600',
  },
  mainBottomRow: {
    marginTop: sy(14),
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  heartCircle: {
    width: sx(34),
    height: sx(34),
    borderRadius: sx(17),
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  heartText: {
    color: '#ff4e86',
    fontSize: sx(16),
    fontWeight: '700',
  },
  playButton: {
    width: sx(122),
    height: sy(40),
    borderRadius: sx(20),
    alignItems: 'center',
    justifyContent: 'center',
  },
  playButtonText: {
    color: '#eef0ff',
    fontSize: sx(14),
    fontWeight: '800',
    letterSpacing: sx(1.2),
  },
  sideCard: {
    position: 'absolute',
    bottom: sy(10),
    width: sx(140),
    height: sy(148),
    borderRadius: sx(18),
    borderWidth: 1,
    borderColor: 'rgba(96,108,178,0.35)',
    paddingHorizontal: sx(10),
    paddingTop: sy(11),
    overflow: 'hidden',
    zIndex: 1,
  },
  leftCard: {
    left: -sx(10),
  },
  rightCard: {
    right: -sx(10),
  },
  sideCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: sx(7),
  },
  sideEmoji: {
    fontSize: sx(21),
  },
  sideTitle: {
    color: '#e6eaff',
    fontSize: sx(12.5),
    fontWeight: '700',
    maxWidth: sx(88),
  },
  sideHandle: {
    marginTop: sy(1),
    color: 'rgba(194,201,236,0.75)',
    fontSize: sx(9),
    fontWeight: '600',
    maxWidth: sx(88),
  },
  sideDistance: {
    marginTop: sy(7),
    color: '#7e58ff',
    fontWeight: '700',
    fontSize: sx(9.5),
  },
  sideStats: {
    marginTop: sy(5),
    gap: sy(2),
  },
  sideStatLine: {
    color: '#d6deff',
    fontSize: sx(8.6),
    fontWeight: '700',
  },
  sideWaveRow: {
    marginTop: sy(7),
    height: sy(18),
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sideWaveBar: {
    width: sx(2.4),
    borderRadius: 1.2,
    backgroundColor: '#7f49f9',
  },
  sideBottomActions: {
    marginTop: sy(8),
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sideActionText: {
    color: '#ff4f86',
    fontSize: sx(15),
  },
  sidePlayBtn: {
    width: sx(28),
    height: sx(28),
    borderRadius: sx(14),
    backgroundColor: '#5529d8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sidePlayText: {
    color: '#f2f4ff',
    fontSize: sx(11),
    marginLeft: sx(1),
  },
  homeIndicator: {
    position: 'absolute',
    bottom: sy(5),
    alignSelf: 'center',
    width: sx(112),
    height: sy(5),
    borderRadius: sy(3),
    backgroundColor: 'rgba(255,255,255,0.96)',
  },
});
