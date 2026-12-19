import React, { useEffect, useMemo } from 'react';
import { ActivityIndicator, View, StyleSheet } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';

import FeedScreen from '../screens/feed/core';
import ExploreScreen from '../screens/feed/ExploreScreen';
import ProfileScreen from '../screens/profile/core';
import EditProfileScreen from '../screens/profile/EditProfileScreen';
import SettingsScreen from '../screens/settings/core';
import SettingsSectionScreen from '../screens/settings/SectionScreen';
import SettingsUserListScreen from '../screens/settings/UserListScreen';
import SettingsEmailVerificationScreen from '../screens/settings/EmailVerificationScreen';
import NotificationsScreen from '../screens/notifications/core';
import VoiceDropDetailScreen from '../screens/dropDetail/core';

import WelcomeScreen from '../screens/auth/WelcomeScreen';
import LoginScreen from '../screens/auth/LoginScreen';
import RegisterScreen from '../screens/auth/RegisterScreen';
import ForgotPasswordScreen from '../screens/auth/ForgotPasswordScreen';
import SetNewPasswordScreen from '../screens/auth/SetNewPasswordScreen';
import CompleteSetupScreen from '../screens/auth/CompleteSetupScreen';

import { APP_ROUTES, AUTH_ROUTES } from './routes';
import { navigationRef, onNavigationReady } from './navigationRef';
import { APP_LINKING } from './deepLinking';
import { resolveStatusFromSession, useAuthStore } from '../store/authStore';
import { useTheme } from '../customStyles/main';
import { AppTabBar } from '../RivalarcUI/components/AppTabBar';
import { RecordingBottomSheet } from '../features/recording/RecordingBottomSheet';

const Stack = createNativeStackNavigator();
const HomeStackNavigator = createNativeStackNavigator();
const Tab = createBottomTabNavigator();
const renderAppTabBar = (props) => <AppTabBar {...props} />;

const HomeStack = () => (
  <HomeStackNavigator.Navigator screenOptions={{ headerShown: false, freezeOnBlur: true }}>
    <HomeStackNavigator.Screen name={APP_ROUTES.HOME_SCREEN} component={FeedScreen} />
    <HomeStackNavigator.Screen name={APP_ROUTES.FULL_MAP} component={ExploreScreen} />
    <HomeStackNavigator.Screen name={APP_ROUTES.EXPLORE} component={ExploreScreen} />
  </HomeStackNavigator.Navigator>
);

const MainTabs = () => {
  return (
    <>
      <Tab.Navigator
        screenOptions={{ headerShown: false, freezeOnBlur: true }}
        tabBar={renderAppTabBar}
      >
        <Tab.Screen name={APP_ROUTES.FEED} component={HomeStack} />
        <Tab.Screen name={APP_ROUTES.PROFILE_TAB} component={ProfileScreen} />
      </Tab.Navigator>
      <RecordingBottomSheet />
    </>
  );
};

const MainStack = () => {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false, freezeOnBlur: true }}>
      <Stack.Screen name={APP_ROUTES.MAIN_TABS} component={MainTabs} />
      <Stack.Screen name={APP_ROUTES.PROFILE} component={ProfileScreen} />
      <Stack.Screen name={APP_ROUTES.DROP_DETAIL} component={VoiceDropDetailScreen} />
      <Stack.Screen name={APP_ROUTES.SETTINGS} component={SettingsScreen} />
      <Stack.Screen name={APP_ROUTES.NOTIFICATIONS} component={NotificationsScreen} />
      <Stack.Screen name={APP_ROUTES.EDIT_PROFILE} component={EditProfileScreen} />
      <Stack.Screen name={APP_ROUTES.SETTINGS_SECTION} component={SettingsSectionScreen} />
      <Stack.Screen name={APP_ROUTES.SETTINGS_USER_LIST} component={SettingsUserListScreen} />
      <Stack.Screen name={APP_ROUTES.SETTINGS_EMAIL_VERIFY} component={SettingsEmailVerificationScreen} />
    </Stack.Navigator>
  );
};

const AuthStack = () => {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false, freezeOnBlur: true }}>
      <Stack.Screen name={AUTH_ROUTES.WELCOME} component={WelcomeScreen} />
      <Stack.Screen name={AUTH_ROUTES.LOGIN} component={LoginScreen} />
      <Stack.Screen name={AUTH_ROUTES.REGISTER} component={RegisterScreen} />
      <Stack.Screen name={AUTH_ROUTES.FORGOT_PASSWORD} component={ForgotPasswordScreen} />
      <Stack.Screen name={AUTH_ROUTES.SET_NEW_PASSWORD} component={SetNewPasswordScreen} />
    </Stack.Navigator>
  );
};

const SetupStack = () => {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false, freezeOnBlur: true }}>
      <Stack.Screen name={AUTH_ROUTES.COMPLETE_SETUP} component={CompleteSetupScreen} />
    </Stack.Navigator>
  );
};

export const AppNavigator = () => {
  const authStatus = useAuthStore((state) => state.status);
  const hasHydrated = useAuthStore((state) => state.hasHydrated);
  const session = useAuthStore((state) => state.session);
  const bootstrap = useAuthStore((state) => state.bootstrap);
  const effectiveStatus =
    authStatus === 'bootstrapping' && session?.username ? resolveStatusFromSession(session) : authStatus;
  const isAuthenticated = effectiveStatus === 'authenticated';
  const isSetupRequired = effectiveStatus === 'setup_required';
  const theme = useTheme();
  const colors = theme?.themeColors;
  const styles = useMemo(() => createStyles(colors), [colors]);

  useEffect(() => {
    if (authStatus === 'idle') {
      bootstrap();
    }
  }, [authStatus, bootstrap]);

  if (!hasHydrated) {
    return (
      <View style={styles.centeredContainer}>
        <ActivityIndicator size="large" color={colors?.textPrimary || colors?.textHigh || '#D4D8F0'} />
      </View>
    );
  }

  return (
    <NavigationContainer ref={navigationRef} onReady={onNavigationReady} linking={APP_LINKING}>
      {isAuthenticated ? <MainStack /> : isSetupRequired ? <SetupStack /> : <AuthStack />}
    </NavigationContainer>
  );
};

const createStyles = (colors = {}) =>
  StyleSheet.create({
    centeredContainer: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.bgMain || '#050918',
    },
  });
