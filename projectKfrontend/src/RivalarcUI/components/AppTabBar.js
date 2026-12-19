import React from 'react';
import { StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { RView } from './RView';
import { RText } from './RText';
import { RIcon } from './RIcon';
import { RTouch } from './RTouch';
import { APP_ROUTES } from '../../navigation/routes';
import { openRecordingSheet } from '../../features/recording/recordingSheetStore';

// Persistent floating Home / Record / Profile control.
// Rendered as an overlay on the main screens so the underlying stack navigator,
// deep-linking and navigationRef stay intact. Active = calm mint,
// inactive = muted; an optional semantic unread dot can sit on any tab.
const TAB_PRESENTATION = {
  [APP_ROUTES.FEED]: { label: 'Home', icon: 'radar' },
  [APP_ROUTES.PROFILE_TAB]: { label: 'Profile', icon: 'profile' },
};

export const AppTabBar = ({ state, navigation, unread = {} }) => {
  const insets = useSafeAreaInsets();

  return (
    <RView
      row
      bg="bgMain"
      style={[styles.bar, { bottom: Math.max(insets.bottom, 8) + 8 }]}
    >
      {state.routes.map((route, index) => {
        const tab = TAB_PRESENTATION[route.name];
        const isActive = state.index === index;
        const tint = isActive ? 'primary' : 'textLow';
        return (
          <React.Fragment key={route.key}>
          {index === 1 ? (
            <RView
              pointerEvents="none"
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={styles.centerSlot}
            />
          ) : null}
          <RTouch
            flex1
            accessibilityRole="tab"
            accessibilityLabel={`${tab.label} tab`}
            accessibilityState={{ selected: isActive }}
            onPress={() => {
              const event = navigation.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });
              if (event.defaultPrevented) {
                return;
              }
              if (route.name === APP_ROUTES.FEED) {
                navigation.navigate(APP_ROUTES.FEED, {
                  screen: APP_ROUTES.HOME_SCREEN,
                });
              } else if (!isActive) {
                navigation.navigate(route.name, route.params);
              }
            }}
            style={styles.tab}
          >
            <RView center>
              <RIcon name={tab.icon} size={22} color={tint} strokeWidth={1.5} />
              {unread[route.name] ? <RView bg="live" style={styles.dot} /> : null}
            </RView>
            <RText type="T5" color={tint} style={styles.label}>
              {tab.label}
            </RText>
          </RTouch>
          </React.Fragment>
        );
      })}
      <RTouch
        onPress={openRecordingSheet}
        accessibilityRole="button"
        accessibilityLabel="Record a voice drop"
        style={styles.recordTouch}
      >
        <RView center style={styles.recordRing}>
          <RView center bg="primary" style={styles.recordButton}>
            <RIcon name="microphone" size={29} color="textInverse" />
          </RView>
        </RView>
      </RTouch>
    </RView>
  );
};

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: 20,
    right: 20,
    height: 66,
    paddingHorizontal: 4,
    justifyContent: 'space-evenly',
    borderWidth: 0,
    borderRadius: 33,
    zIndex: 30,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.2,
    shadowRadius: 9,
    elevation: 8,
  },
  tab: {
    flexBasis: 0,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  label: {
    fontSize: 11,
    marginTop: 4,
  },
  dot: {
    position: 'absolute',
    top: -2,
    right: -6,
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  recordTouch: {
    position: 'absolute',
    left: '33.333%',
    top: -12,
    width: '33.333%',
    height: 90,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerSlot: {
    flex: 1,
    flexBasis: 0,
  },
  recordRing: {
    width: 82,
    height: 82,
    borderRadius: 41,
    backgroundColor: 'transparent',
    borderWidth: 0,
  },
  recordButton: {
    width: 74,
    height: 74,
    borderRadius: 37,
    borderWidth: 0,
  },
});
