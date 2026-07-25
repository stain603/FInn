import React from 'react';
import { Platform, StyleSheet, View, ViewStyle, StyleProp } from 'react-native';
import { BlurView } from 'expo-blur';

interface GlassSurfaceProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  intensity?: number;
}

/**
 * Superfície translúcida consistente.
 * No Android (especialmente builds instalados), BlurView costuma degradar
 * e esconder animações — usamos fallback sólido estável.
 */
export default function GlassSurface({
  children,
  style,
  intensity = 35,
}: GlassSurfaceProps) {
  if (Platform.OS === 'android') {
    return <View style={[styles.androidFallback, style]}>{children}</View>;
  }

  return (
    <BlurView intensity={intensity} tint="dark" style={style}>
      {children}
    </BlurView>
  );
}

const styles = StyleSheet.create({
  androidFallback: {
    backgroundColor: 'rgba(15, 23, 42, 0.94)',
  },
});
