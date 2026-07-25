import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLanguage } from '@/contexts/LanguageContext';
import {
  countDueInstallments,
  countPayableInstallments,
  formatCurrency,
  formatDaysUntilDueLabel,
} from '@/services/financialMetrics';
import { Contract } from '@/types/contract';

interface MarkPaymentModalProps {
  visible: boolean;
  onClose: () => void;
  onConfirm: (count: number) => Promise<void>;
  clientName: string;
  contract?: Contract;
}

export default function MarkPaymentModal({
  visible,
  onClose,
  onConfirm,
  clientName,
  contract,
}: MarkPaymentModalProps) {
  const { t } = useLanguage();
  const [selectedCount, setSelectedCount] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const dueCount = useMemo(
    () => (contract ? countDueInstallments(contract) : 0),
    [contract]
  );
  const payableCount = useMemo(
    () => (contract ? countPayableInstallments(contract) : 0),
    [contract]
  );

  useEffect(() => {
    if (!visible) return;
    setSelectedCount(dueCount > 0 ? Math.min(dueCount, payableCount || 1) : 1);
    setIsSubmitting(false);
  }, [visible, dueCount, payableCount]);

  if (!contract) {
    return null;
  }

  const totalValue = selectedCount * contract.valorParcela;
  const dueLabel = contract.proximoVencimento
    ? formatDaysUntilDueLabel(contract.proximoVencimento)
    : null;

  const adjustCount = (delta: number) => {
    setSelectedCount(prev => Math.max(1, Math.min(payableCount, prev + delta)));
  };

  const handleConfirm = async () => {
    if (isSubmitting || selectedCount < 1) return;
    setIsSubmitting(true);
    try {
      await onConfirm(selectedCount);
      onClose();
    } catch {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View style={styles.container}>
          <View style={styles.header}>
            <View style={styles.headerIcon}>
              <Ionicons name="cash-outline" size={22} color="#10B981" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{t('markPayment')}</Text>
              <Text style={styles.subtitle} numberOfLines={1}>{clientName}</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeButton} disabled={isSubmitting}>
              <Ionicons name="close" size={22} color="#9CA3AF" />
            </TouchableOpacity>
          </View>

          <View style={styles.summaryBox}>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>{t('installmentValue')}</Text>
              <Text style={styles.summaryValue}>{formatCurrency(contract.valorParcela)}</Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>{t('remainingInstallmentsLabel')}</Text>
              <Text style={styles.summaryValue}>{payableCount}</Text>
            </View>
            {dueCount > 0 && (
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>{t('dueInstallments')}</Text>
                <Text style={[styles.summaryValue, styles.dueValue]}>{dueCount}</Text>
              </View>
            )}
            {dueLabel && (
              <View style={styles.dueChip}>
                <Ionicons name="calendar-outline" size={14} color="#F59E0B" />
                <Text style={styles.dueChipText}>{dueLabel}</Text>
              </View>
            )}
          </View>

          <Text style={styles.sectionLabel}>{t('selectInstallmentsToPay')}</Text>

          <View style={styles.stepper}>
            <TouchableOpacity
              style={[styles.stepperButton, selectedCount <= 1 && styles.stepperButtonDisabled]}
              onPress={() => adjustCount(-1)}
              disabled={selectedCount <= 1 || isSubmitting}
            >
              <Ionicons name="remove" size={20} color="#FFFFFF" />
            </TouchableOpacity>
            <View style={styles.stepperValueBox}>
              <Text style={styles.stepperValue}>{selectedCount}</Text>
              <Text style={styles.stepperHint}>
                {selectedCount === 1 ? t('installmentSingular') : t('installments')}
              </Text>
            </View>
            <TouchableOpacity
              style={[
                styles.stepperButton,
                selectedCount >= payableCount && styles.stepperButtonDisabled,
              ]}
              onPress={() => adjustCount(1)}
              disabled={selectedCount >= payableCount || isSubmitting}
            >
              <Ionicons name="add" size={20} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          <View style={styles.quickActions}>
            <TouchableOpacity
              style={[styles.quickChip, selectedCount === 1 && styles.quickChipActive]}
              onPress={() => setSelectedCount(1)}
              disabled={isSubmitting}
            >
              <Text style={[styles.quickChipText, selectedCount === 1 && styles.quickChipTextActive]}>
                {t('payOneInstallment')}
              </Text>
            </TouchableOpacity>
            {dueCount > 1 && (
              <TouchableOpacity
                style={[styles.quickChip, selectedCount === dueCount && styles.quickChipActive]}
                onPress={() => setSelectedCount(dueCount)}
                disabled={isSubmitting}
              >
                <Text
                  style={[
                    styles.quickChipText,
                    selectedCount === dueCount && styles.quickChipTextActive,
                  ]}
                >
                  {t('payAllDue', { count: dueCount })}
                </Text>
              </TouchableOpacity>
            )}
            {payableCount > 1 && (
              <TouchableOpacity
                style={[
                  styles.quickChip,
                  selectedCount === payableCount && styles.quickChipActive,
                ]}
                onPress={() => setSelectedCount(payableCount)}
                disabled={isSubmitting}
              >
                <Text
                  style={[
                    styles.quickChipText,
                    selectedCount === payableCount && styles.quickChipTextActive,
                  ]}
                >
                  {t('payAllPending', { count: payableCount })}
                </Text>
              </TouchableOpacity>
            )}
          </View>

          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>{t('totalToRegister')}</Text>
            <Text style={styles.totalValue}>{formatCurrency(totalValue)}</Text>
          </View>

          <View style={styles.actions}>
            <TouchableOpacity
              style={[styles.button, styles.cancelButton]}
              onPress={onClose}
              disabled={isSubmitting}
            >
              <Text style={styles.cancelButtonText}>{t('cancel')}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.button, styles.confirmButton, isSubmitting && styles.buttonDisabled]}
              onPress={handleConfirm}
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.confirmButtonText}>{t('confirmPayment')}</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  container: {
    backgroundColor: '#0B1329',
    borderRadius: 20,
    padding: 20,
    width: '100%',
    maxWidth: 400,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
  },
  headerIcon: {
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    borderRadius: 12,
    padding: 8,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '700',
  },
  subtitle: {
    color: '#9CA3AF',
    fontSize: 13,
    marginTop: 2,
  },
  closeButton: {
    padding: 4,
  },
  summaryBox: {
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    marginBottom: 16,
    gap: 8,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryLabel: {
    color: '#9CA3AF',
    fontSize: 13,
  },
  summaryValue: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  dueValue: {
    color: '#F59E0B',
  },
  dueChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  dueChipText: {
    color: '#F59E0B',
    fontSize: 12,
    fontWeight: '600',
  },
  sectionLabel: {
    color: '#9CA3AF',
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    marginBottom: 10,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    marginBottom: 14,
  },
  stepperButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperButtonDisabled: {
    opacity: 0.35,
  },
  stepperValueBox: {
    alignItems: 'center',
    minWidth: 80,
  },
  stepperValue: {
    color: '#FFFFFF',
    fontSize: 28,
    fontWeight: '700',
  },
  stepperHint: {
    color: '#6B7280',
    fontSize: 12,
    marginTop: 2,
  },
  quickActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 16,
  },
  quickChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  quickChipActive: {
    backgroundColor: 'rgba(37, 99, 235, 0.2)',
    borderColor: '#2563EB',
  },
  quickChipText: {
    color: '#9CA3AF',
    fontSize: 12,
    fontWeight: '600',
  },
  quickChipTextActive: {
    color: '#FFFFFF',
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 18,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.06)',
  },
  totalLabel: {
    color: '#9CA3AF',
    fontSize: 14,
    fontWeight: '600',
  },
  totalValue: {
    color: '#10B981',
    fontSize: 20,
    fontWeight: '700',
  },
  actions: {
    flexDirection: 'row',
    gap: 12,
  },
  button: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
  },
  cancelButton: {
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  confirmButton: {
    backgroundColor: '#10B981',
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  cancelButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
  confirmButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
});
