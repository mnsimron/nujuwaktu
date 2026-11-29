import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import {
  Animated,
  Easing,
  StyleSheet,
  View,
} from 'react-native';

import { COLORS, SPACING, TYPOGRAPHY } from '@/constants/theme';

interface AnimatedSplashScreenProps {
  onAnimationComplete: () => void;
}

export function AnimatedSplashScreen({
  onAnimationComplete,
}: AnimatedSplashScreenProps) {
  const [overlayOpacity] = useState(() => new Animated.Value(1));
  const [gradientOpacity] = useState(() => new Animated.Value(0));
  const [iconOpacity] = useState(() => new Animated.Value(0));
  const [iconScale] = useState(() => new Animated.Value(0.85));
  const [taglineOpacity] = useState(() => new Animated.Value(0));
  const [taglineTranslateY] = useState(() => new Animated.Value(12));

  useEffect(() => {
    const iconEntrance = Animated.parallel([
      Animated.timing(iconScale, {
        toValue: 1,
        duration: 450,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(iconOpacity, {
        toValue: 1,
        duration: 450,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);
    const taglineEntrance = Animated.parallel([
      Animated.timing(taglineOpacity, {
        toValue: 1,
        duration: 250,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(taglineTranslateY, {
        toValue: 0,
        duration: 250,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);
    const introEntrance = Animated.sequence([
      iconEntrance,
      Animated.delay(70),
      taglineEntrance,
    ]);
    const animation = Animated.sequence([
      Animated.parallel([
        Animated.timing(gradientOpacity, {
          toValue: 1,
          duration: 500,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        introEntrance,
      ]),
      Animated.delay(200),
      Animated.timing(overlayOpacity, {
        toValue: 0,
        duration: 400,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);

    animation.start(({ finished }) => {
      if (finished) onAnimationComplete();
    });

    return () => {
      animation.stop();
    };
  }, [
    gradientOpacity,
    iconOpacity,
    iconScale,
    onAnimationComplete,
    overlayOpacity,
    taglineOpacity,
    taglineTranslateY,
  ]);

  return (
    <Animated.View
      style={[styles.overlay, { opacity: overlayOpacity }]}>
      <View style={styles.background}>
        <Animated.View
          style={[styles.gradientLayer, { opacity: gradientOpacity }]}>
          <LinearGradient
            colors={[COLORS.primary, COLORS.primaryDark]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.gradient}
          />
        </Animated.View>
        <View style={styles.content}>
          <Animated.Image
            style={[
              styles.logo,
              {
                opacity: iconOpacity,
                transform: [{ scale: iconScale }],
              },
            ]}
            source={require('../../assets/images/nuju-icon.jpeg')}
            resizeMode="contain"
            accessible
            accessibilityLabel="Logo NujuWaktu"
          />
          <Animated.Text
            style={[
              styles.tagline,
              {
                opacity: taglineOpacity,
                transform: [{ translateY: taglineTranslateY }],
              },
            ]}>
            Tepat Waktu, Tepat Arah.
          </Animated.Text>
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 1,
  },
  background: {
    flex: 1,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  gradientLayer: {
    ...StyleSheet.absoluteFill,
  },
  gradient: {
    flex: 1,
  },
  content: {
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
  },
  logo: {
    width: 176,
    height: 176,
    borderRadius: 28,
  },
  tagline: {
    color: COLORS.secondary,
    fontSize: TYPOGRAPHY.subheading,
    fontWeight: '600',
    marginTop: SPACING.xs,
  },
});
