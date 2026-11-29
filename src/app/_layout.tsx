import * as SplashScreen from 'expo-splash-screen';
import { Stack } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AnimatedSplashScreen } from '@/components/AnimatedSplashScreen';
import { COLORS } from '@/constants/theme';

void SplashScreen.preventAutoHideAsync().catch((error: unknown) => {
  console.warn('Unable to hold the native splash screen:', error);
});

export default function RootLayout() {
  const [showAnimatedSplash, setShowAnimatedSplash] = useState(true);
  const [rootLaidOut, setRootLaidOut] = useState(false);

  const hideNativeSplash = useCallback(() => {
    if (rootLaidOut) return;
    setRootLaidOut(true);
    void SplashScreen.hideAsync().catch((error: unknown) => {
      console.warn('Unable to hide the native splash screen:', error);
    });
  }, [rootLaidOut]);

  const handleAnimationComplete = useCallback(() => {
    setShowAnimatedSplash(false);
  }, []);

  return (
    <View style={styles.root} onLayout={hideNativeSplash}>
      <Stack screenOptions={{ headerShown: false }} />
      {showAnimatedSplash ? (
        <AnimatedSplashScreen
          onAnimationComplete={handleAnimationComplete}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
});
