import React, { useMemo } from 'react';
import { Alert, Platform, Pressable, StyleSheet } from 'react-native';

import { AUTH_ROUTES } from '../../navigation/routes';
import {
  signInWithAppleProvider,
  signInWithGoogleProvider,
} from '../../services/auth/socialProviders';
import { useAuthStore } from '../../store/authStore';
import { useTheme } from '../../customStyles/main';
import { RView } from '../../RivalarcUI/components/RView';
import MapView, { PROVIDER_GOOGLE } from 'react-native-maps';
import { RScreen } from '../../RivalarcUI/components/RScreen';
import { RGradient } from '../../RivalarcUI/components/RGradient';
import { AuthBrandHeader } from './components/AuthBrandHeader';
import { AuthSocialButtons } from './components/AuthSocialButtons';
import { RText as Text } from '../../RivalarcUI/components/RText';
import { height, width } from '../../constants';
import { shouldUseGoogleMapsProvider } from '../../utils/mapProvider';
import { VOICE_DROP_GOOGLE_DARK_STYLE } from '../../config/googleMapStyle';
import { APP_CONFIG } from '../../config';

const DEFAULT_MAP_REGION = {
  latitude: Number(APP_CONFIG?.map?.defaultRegion?.latitude || 41.8781),
  longitude: Number(APP_CONFIG?.map?.defaultRegion?.longitude || -87.6298),
  latitudeDelta: Number(APP_CONFIG?.map?.defaultRegion?.latitudeDelta || 0.03),
  longitudeDelta: Number(APP_CONFIG?.map?.defaultRegion?.longitudeDelta || 0.03),
};

const WelcomeScreen = ({ navigation }) => {
  const loginWithSocial = useAuthStore((state) => state.loginWithSocial);
  const clearError = useAuthStore((state) => state.clearError);
  const theme = useTheme();
  const colors = theme?.themeColors;
  const styles = useMemo(() => createStyles(colors), [colors]);

  const onGoogle = async () => {
    try {
      const provider = await signInWithGoogleProvider();
      await loginWithSocial({
        provider: 'google',
        token: provider.token,
        email: provider.email,
        providerUserId: provider.providerUserId,
        fullName: provider.fullName,
      });
    } catch (socialError) {
      Alert.alert('Google login', socialError?.message || 'Google sign-in failed');
    }
  };

  const onApple = async () => {
    try {
      const provider = await signInWithAppleProvider();
      await loginWithSocial({
        provider: 'apple',
        token: provider.token,
        email: provider.email,
        providerUserId: provider.providerUserId,
        fullName: provider.fullName,
      });
    } catch (socialError) {
      Alert.alert('Apple login', socialError?.message || 'Apple sign-in failed');
    }
  };

  return (
    <RView flex1>
      <MapView
        style={styles.mapPreview}
        userInterfaceStyle="dark"
        customMapStyle={VOICE_DROP_GOOGLE_DARK_STYLE}
        provider={shouldUseGoogleMapsProvider() ? PROVIDER_GOOGLE : undefined}
        initialRegion={DEFAULT_MAP_REGION}
        showsUserLocation={false}
        showsMyLocationButton={false}
        scrollEnabled={false}
        zoomEnabled={false}
        rotateEnabled={false}
        pitchEnabled={false}
        toolbarEnabled={false}
        cacheEnabled
        liteMode={Platform.OS === 'android'}
      />
        <RView position={'absolute'} flex1 height={height} width={width}>
          
          <RView position="absolute" bottom={0} width={width}>
            <RGradient 
              colors={['transparent', colors?.backdrop || 'rgba(2,7,18,0.66)', colors?.background || '#0A0E1A']}            
              preset='custom'
            >
              <RScreen safe>
                <RView px="lg">
                  <AuthBrandHeader
                    title="Welcome"
                    subtitle="Create an account or continue with your social profile."
                  />
                </RView>
                <RView gap={'md'} py={'xl'} px={'lg'} mb={'xl'}>
                  <Pressable
                    style={styles.primaryButton}
                    onPress={() => {
                      clearError();
                      navigation.navigate(AUTH_ROUTES.LOGIN);
                    }}
                  >
                    <Text style={styles.primaryButtonText}>Get Started</Text>
                  </Pressable>

                  {/* <Pressable
                    style={styles.secondaryButton}
                    onPress={() => {
                      clearError();
                      navigation.navigate(AUTH_ROUTES.REGISTER);
                    }}
                  >
                    <Text style={styles.secondaryButtonText}>Create Account</Text>
                  </Pressable> */}

                  <AuthSocialButtons onGoogle={onGoogle} onApple={onApple} />
                </RView>
              </RScreen>
            </RGradient>
          </RView>
        </RView>
    </RView>
  );
};

const createStyles = (colors = {}) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.bgMain || '#0A0E1A',
      paddingHorizontal: 24,
      paddingTop: 88,
    },
    title: {
      fontSize: 36,
      fontWeight: '700',
      color: colors.textPrimary || colors.textHigh || '#F2F5FA',
    },
    subtitle: {
      marginTop: 12,
      fontSize: 16,
      color: colors.textSecondary || colors.textMedium || '#C6CDDD',
    },
    loadingContainer: {
      marginTop: 56,
      alignItems: 'center',
      gap: 14,
    },
    loadingText: {
      fontSize: 14,
      color: colors.textSecondary || colors.textMedium || '#C6CDDD',
    },    
    primaryButton: {
      backgroundColor: colors.primary || '#4DA6FF',
      borderRadius: 12,
      paddingVertical: 14,
      alignItems: 'center',
    },
    primaryButtonText: {
      color: '#0A0E1A' || colors.textInverse || '#0A0E1A',
      fontSize: 16,
      fontWeight: '600',
    },
    secondaryButton: {
      backgroundColor: colors.buttonSecondaryBg || 'transparent',
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.buttonSecondaryBorder || colors.borderMedium || 'rgba(130,93,220,0.28)',
      paddingVertical: 14,
      alignItems: 'center',
    },
    secondaryButtonText: {
      color: colors.buttonSecondaryText || colors.textSecondary || '#C6CDDD',
      fontSize: 16,
      fontWeight: '600',
    },
    errorText: {
      marginTop: 18,
      color: colors.error || '#FF4D5E',
      fontSize: 14,
    },
    mapPreview: {
      ...StyleSheet.absoluteFillObject,
    },
    mapScreen: {
      flex: 1,
    },
  });

export default WelcomeScreen;
