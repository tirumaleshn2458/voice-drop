import React from 'react';
import { StyleSheet, useColorScheme } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { ThemeProvider } from './src/customStyles/main';
import { AppNavigator } from './src/navigation/AppNavigator';
import { DS } from './src/RivalarcUI/designSystem';
import { useAuthStore } from './src/store/authStore';
import { useSettingsStore } from './src/store/settingsStore';

const AppRoot = () => {
  const systemColorScheme = useColorScheme();
  const authStatus = useAuthStore((state) => state.status);
  const settingsStatus = useSettingsStore((state) => state.status);
  const settings = useSettingsStore((state) => state.settings);
  const bootstrapLocalPreferences = useSettingsStore((state) => state.bootstrapLocalPreferences);
  const loadSettings = useSettingsStore((state) => state.loadSettings);

  React.useEffect(() => {
    bootstrapLocalPreferences();
  }, [bootstrapLocalPreferences]);

  React.useEffect(() => {
    if (authStatus !== 'authenticated') {
      return;
    }

    if (settingsStatus === 'idle' || settingsStatus === 'error') {
      loadSettings().catch(() => {});
    }
  }, [authStatus, loadSettings, settingsStatus]);

  const preferredThemeMode = `${settings?.appearance?.theme_mode || 'system'}`.toLowerCase();
  const resolvedMode =
    preferredThemeMode === 'system'
      ? systemColorScheme === 'light'
        ? 'light'
        : 'dark'
      : preferredThemeMode === 'light'
        ? 'light'
        : 'dark';

  const themeValue = React.useMemo(() => {
    const isLight = resolvedMode === 'light';
    return {
      mode: resolvedMode,
      themeColors: isLight ? DS.COLORS_LIGHT : DS.COLORS_DARK,
      themeGradients: isLight ? DS.GRADIENTS_LIGHT : DS.GRADIENTS_DARK,
    };
  }, [resolvedMode]);

  return (
    <ThemeProvider value={themeValue}>
      <AppNavigator />
    </ThemeProvider>
  );
};

function App() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <AppRoot />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});

export default App;
