import React, { useEffect, useState } from "react";
import {
  Text,
  StyleSheet,
  Pressable,
  View,
} from "react-native";

import GlassSurface from "@/components/base/glass-surface";

import Svg, {
  Path,
  Defs,
  LinearGradient as SvgGradient,
  Stop,
} from "react-native-svg";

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

export default function LoanedCard() {
  const { metrics, isLoading } = useApp();
  const { t } = useLanguage();

  const opacity = useSharedValue(0);
  const translateY = useSharedValue(40);
  const pressScale = useSharedValue(1);
  const glowX = useSharedValue(-30);
  const value = useSharedValue(0);

  const [displayValue, setDisplayValue] = useState("R$ 0");

  useEffect(() => {
    if (isLoading) return;
    const target = metrics.capitalInvestido ?? 0;
    let current = 0;
    const steps = 40;
    const increment = Math.max(1, target / steps);
    const timer = setInterval(() => {
      current = Math.min(current + increment, target);
      setDisplayValue(formatCurrency(Math.floor(current)));
      if (current >= target) clearInterval(timer);
    }, 45);
    return () => clearInterval(timer);
  }, [metrics.capitalInvestido, isLoading]);

  useEffect(() => {
    opacity.value = withDelay(150, withTiming(1, { duration: 700 }));
    translateY.value = withDelay(
      150,
      withSpring(0, { damping: 18, stiffness: 120 })
    );

    if (!isLoading && metrics?.capitalInvestido !== undefined && metrics?.capitalInvestido !== null) {
      value.value = withDelay(
        500,
        withTiming(metrics.capitalInvestido, {
          duration: 1600,
          easing: Easing.out(Easing.cubic),
        })
      );
    }

    glowX.value = withRepeat(
      withSequence(
        withTiming(20, { duration: 5000 }),
        withTiming(-30, { duration: 5000 })
      ),
      -1
    );
  }, [metrics.capitalInvestido, isLoading]);

  const cardStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [
      { translateY: translateY.value },
      { scale: pressScale.value },
    ],
  }));

  const glowStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: glowX.value }],
  }));

  const transitLabel =
    metrics.valorEmTransito > 0
      ? `${formatCurrency(metrics.valorEmTransito)} ${t('emTransito')}`
      : t('semValoresTransito');

  const growthLabel =
    metrics.capitalInvestido > 0
      ? `+${(((metrics.carteiraTotal - metrics.capitalInvestido) / metrics.capitalInvestido) * 100).toFixed(1)}%`
      : '0%';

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
            {t('loaned')}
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

        <Svg width="100%" height={36} viewBox="0 0 180 50" preserveAspectRatio="none">
          <Defs>
            <SvgGradient id="lineGradient" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0%" stopColor="#06B6D4" />
              <Stop offset="100%" stopColor="#3B82F6" />
            </SvgGradient>
          </Defs>
          <Path
            d="M0 35 C20 10,40 40,60 18 S100 5,120 20 S150 35,180 12"
            stroke="url(#lineGradient)"
            strokeWidth="4"
            fill="none"
            strokeLinecap="round"
          />
        </Svg>

        <View style={styles.footer}>
          <Text style={styles.contracts} numberOfLines={2}>
            {transitLabel}
          </Text>
          <Text style={styles.growth} numberOfLines={1}>
            {growthLabel}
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
  footer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    gap: 8,
  },
  contracts: {
    color: "#64748B",
    fontSize: 11,
    lineHeight: 14,
    flex: 1,
    flexShrink: 1,
  },
  growth: {
    color: "#22C55E",
    fontWeight: "700",
    fontSize: 12,
    flexShrink: 0,
  },
  glow: {
    position: "absolute",
    width: 140,
    height: 140,
    borderRadius: 999,
    backgroundColor: "rgba(6,182,212,0.18)",
    right: -30,
    top: -20,
  },
});
