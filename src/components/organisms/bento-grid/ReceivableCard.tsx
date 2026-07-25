import React, { useEffect, useState } from "react";
import {
  Text,
  StyleSheet,
  Pressable,
  View,
} from "react-native";

import GlassSurface from "@/components/base/glass-surface";

import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withDelay,
  withSpring,
  withTiming,
  withRepeat,
  withSequence,
  Easing,
} from "react-native-reanimated";

import { useApp } from "@/contexts/AppContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { formatCurrency } from "@/services/financialMetrics";

const AnimatedPressable =
  Animated.createAnimatedComponent(Pressable);

export default function ReceivableCard() {
  const { metrics, isLoading } = useApp();
  const { t } = useLanguage();

  const opacity = useSharedValue(0);
  const translateY = useSharedValue(40);
  const pressScale = useSharedValue(1);
  const glowScale = useSharedValue(1);
  const glowOpacity = useSharedValue(0.15);
  const value = useSharedValue(0);

  const [displayValue, setDisplayValue] = useState("R$ 0");

  useEffect(() => {
    if (isLoading) return;
    const target = metrics.valorEmTransito ?? 0;
    let current = 0;
    const steps = 40;
    const increment = Math.max(1, target / steps);
    const timer = setInterval(() => {
      current = Math.min(current + increment, target);
      setDisplayValue(formatCurrency(Math.floor(current)));
      if (current >= target) clearInterval(timer);
    }, 45);
    return () => clearInterval(timer);
  }, [metrics.valorEmTransito, isLoading]);

  useEffect(() => {
    opacity.value = withDelay(250, withTiming(1, { duration: 700 }));
    translateY.value = withDelay(
      250,
      withSpring(0, { damping: 18, stiffness: 120 })
    );

    if (!isLoading && metrics?.valorEmTransito !== undefined && metrics?.valorEmTransito !== null) {
      value.value = withDelay(
        700,
        withTiming(metrics.valorEmTransito, {
          duration: 1800,
          easing: Easing.out(Easing.cubic),
        })
      );
    }

    glowScale.value = withRepeat(
      withSequence(
        withTiming(1.15, { duration: 1800 }),
        withTiming(1, { duration: 1800 })
      ),
      -1
    );

    glowOpacity.value = withRepeat(
      withSequence(
        withTiming(0.28, { duration: 1800 }),
        withTiming(0.12, { duration: 1800 })
      ),
      -1
    );
  }, [metrics.valorEmTransito, isLoading]);

  const cardStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [
      { translateY: translateY.value },
      { scale: pressScale.value },
    ],
  }));

  const glowStyle = useAnimatedStyle(() => ({
    opacity: glowOpacity.value,
    transform: [{ scale: glowScale.value }],
  }));

  return (
    <AnimatedPressable
      style={[styles.card, cardStyle]}
      onPressIn={() => {
        pressScale.value = withSpring(0.98);
      }}
      onPressOut={() => {
        pressScale.value = withSpring(1);
      }}
    >
      <Animated.View style={[styles.glow, glowStyle]} />

      <GlassSurface intensity={35} style={styles.content}>
        <View style={styles.headerBlock}>
          <Text style={styles.label} numberOfLines={1}>
            {t('receivable')}
          </Text>
          <Text
            style={styles.value}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.65}
          >
            {displayValue}
          </Text>
        </View>

        <Text style={styles.subtitle} numberOfLines={2}>
          {t('activeDebtBalance')}
        </Text>

        <View style={styles.footer}>
          <View style={styles.indicator} />
          <Text style={styles.footerText} numberOfLines={1}>
            {t('outstandingBalance')}
          </Text>
        </View>
      </GlassSurface>
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    minHeight: 168,
    borderRadius: 24,
    overflow: "hidden",
    backgroundColor: "rgba(15,23,42,0.9)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.05)",
  },
  content: {
    flex: 1,
    padding: 16,
    justifyContent: "space-between",
    gap: 10,
  },
  headerBlock: {
    gap: 4,
  },
  label: {
    color: "#94A3B8",
    fontSize: 12,
    fontWeight: "600",
  },
  value: {
    color: "#FFF",
    fontSize: 20,
    fontWeight: "800",
  },
  subtitle: {
    color: "#64748B",
    fontSize: 11,
    lineHeight: 15,
  },
  footer: {
    flexDirection: "row",
    alignItems: "center",
  },
  indicator: {
    width: 8,
    height: 8,
    borderRadius: 999,
    backgroundColor: "#22C55E",
    marginRight: 8,
    flexShrink: 0,
  },
  footerText: {
    color: "#4ADE80",
    fontSize: 12,
    fontWeight: "600",
    flexShrink: 1,
  },
  glow: {
    position: "absolute",
    width: 170,
    height: 170,
    borderRadius: 999,
    backgroundColor: "rgba(34,197,94,0.25)",
    top: -30,
    right: -30,
  },
});
