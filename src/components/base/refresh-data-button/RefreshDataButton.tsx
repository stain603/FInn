import React, { useCallback, useEffect, useState } from 'react';
import { TouchableOpacity, Text, StyleSheet, ActivityIndicator, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '@/contexts/AppContext';
import { useLanguage } from '@/contexts/LanguageContext';
import FeedbackBanner from '@/components/base/feedback-banner';

interface RefreshDataButtonProps {
  style?: ViewStyle;
  compact?: boolean;
}

export default function RefreshDataButton({ style, compact = false }: RefreshDataButtonProps) {
  const { refreshSystemData, isRefreshing } = useApp();
  const { t } = useLanguage();
  const [feedback, setFeedback] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [compactSuccess, setCompactSuccess] = useState(false);

  useEffect(() => {
    if (!compactSuccess) return;
    const timer = setTimeout(() => setCompactSuccess(false), 1000);
    return () => clearTimeout(timer);
  }, [compactSuccess]);

  const handleRefresh = useCallback(async () => {
    const result = await refreshSystemData();

    if (result.success) {
      if (compact) {
        setCompactSuccess(true);
      } else {
        setFeedback({ message: t('dataRefreshSuccess'), type: 'success' });
      }
    } else if (!compact) {
      setFeedback({ message: t('dataRefreshError'), type: 'error' });
    }
  }, [refreshSystemData, t, compact]);

  const renderIcon = () => {
    if (isRefreshing) {
      return <ActivityIndicator size="small" color={compactSuccess ? '#10B981' : '#60A5FA'} />;
    }
    if (compact && compactSuccess) {
      return <Ionicons name="checkmark-circle" size={22} color="#10B981" />;
    }
    return <Ionicons name="refresh" size={compact ? 18 : 16} color="#60A5FA" />;
  };

  return (
    <>
      <TouchableOpacity
        style={[
          styles.button,
          compact && styles.buttonCompact,
          compact && compactSuccess && styles.buttonCompactSuccess,
          style,
        ]}
        onPress={handleRefresh}
        disabled={isRefreshing || compactSuccess}
        activeOpacity={0.7}
      >
        {renderIcon()}
        {!compact && (
          <Text style={styles.buttonText}>
            {isRefreshing ? t('refreshingData') : t('refreshData')}
          </Text>
        )}
      </TouchableOpacity>

      {!compact && (
        <FeedbackBanner
          visible={!!feedback}
          message={feedback?.message || ''}
          type={feedback?.type}
          onHide={() => setFeedback(null)}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(37, 99, 235, 0.15)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(37, 99, 235, 0.3)',
  },
  buttonCompact: {
    width: 40,
    height: 40,
    paddingHorizontal: 0,
    paddingVertical: 0,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  buttonCompactSuccess: {
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    borderColor: 'rgba(16, 185, 129, 0.35)',
  },
  buttonText: {
    color: '#60A5FA',
    fontSize: 12,
    fontWeight: '700',
  },
});
