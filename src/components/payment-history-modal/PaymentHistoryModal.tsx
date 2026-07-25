import React, { useMemo, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useLanguage } from "@/contexts/LanguageContext";
import { useApp } from "@/contexts/AppContext";
import ConfirmDialog from "@/components/base/confirm-dialog";
import {
  formatCurrency,
  getInstallmentProgress,
  formatDaysUntilDueLabel,
  getPaymentDelayDays,
  isOverdue,
  parseToLocalDate,
} from "@/services/financialMetrics";
import { Payment } from "@/types";
import { Contract } from "@/types/contract";
import { triggerSuccessFeedback } from "@/utils/feedbackUtils";

interface PaymentHistoryModalProps {
  visible: boolean;
  onClose: () => void;
  payments: Payment[];
  clientName: string;
  contract?: Contract;
  isLoading?: boolean;
}

export default function PaymentHistoryModal({
  visible,
  onClose,
  payments,
  clientName,
  contract,
  isLoading = false,
}: PaymentHistoryModalProps) {
  const { t } = useLanguage();
  const { charges, undoPayment } = useApp();
  const [dialogVisible, setDialogVisible] = useState(false);
  const [dialogConfig, setDialogConfig] = useState<{
    title: string;
    message: string;
    onConfirm: () => void;
    destructive?: boolean;
  } | null>(null);

  const progress = contract ? getInstallmentProgress(contract) : null;

  const sortedPayments = useMemo(
    () =>
      [...payments].sort(
        (a, b) => new Date(b.dataPagamento).getTime() - new Date(a.dataPagamento).getTime()
      ),
    [payments]
  );

  const latestPaymentId = sortedPayments[0]?.id;

  const dueLabel =
    contract?.proximoVencimento && contract.status !== 'quitado'
      ? formatDaysUntilDueLabel(contract.proximoVencimento)
      : null;

  const formatShortDate = (dateString: string) =>
    parseToLocalDate(dateString).toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: '2-digit',
    });

  const handleUndo = (payment: Payment) => {
    setDialogConfig({
      title: t('undoPaymentTitle'),
      message: t('undoPaymentMessage', {
        name: clientName,
        value: formatCurrency(payment.valor),
      }),
      destructive: true,
      onConfirm: async () => {
        try {
          await undoPayment(payment.id);
          setDialogVisible(false);
          await triggerSuccessFeedback();
        } catch (error: any) {
          setDialogConfig({
            title: t('error'),
            message: error?.message || t('undoPaymentError'),
            onConfirm: () => setDialogVisible(false),
          });
          setDialogVisible(true);
          throw error;
        }
      },
    });
    setDialogVisible(true);
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={true}
      onRequestClose={onClose}
    >
      <View style={styles.modalOverlay}>
        <View style={styles.modalContent}>
          <View style={styles.modalHeader}>
            <View style={styles.headerLeft}>
              <View style={styles.headerIcon}>
                <Ionicons name="list-outline" size={24} color="#8B5CF6" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalTitle}>{t('paymentHistory')}</Text>
                <Text style={styles.clientName} numberOfLines={1}>{clientName}</Text>
              </View>
            </View>
            <TouchableOpacity style={styles.closeButton} onPress={onClose}>
              <Ionicons name="close" size={24} color="#9CA3AF" />
            </TouchableOpacity>
          </View>

          {contract && progress && (
            <View style={styles.statsSection}>
              <Text style={styles.sectionTitle}>{t('financialSummary')}</Text>

              <View style={styles.summaryGrid}>
                <View style={styles.summaryItem}>
                  <Text style={styles.summaryLabel}>{t('loanAmount')}</Text>
                  <Text style={styles.summaryValue}>{formatCurrency(contract.valorEmprestado)}</Text>
                </View>
                <View style={styles.summaryItem}>
                  <Text style={styles.summaryLabel}>{t('totalReceive')}</Text>
                  <Text style={styles.summaryValue}>{formatCurrency(contract.valorTotalReceber)}</Text>
                </View>
                <View style={styles.summaryItem}>
                  <Text style={styles.summaryLabel}>{t('profit')}</Text>
                  <Text style={[styles.summaryValue, styles.profitColor]}>
                    {formatCurrency(contract.lucroEsperado)}
                  </Text>
                </View>
                <View style={styles.summaryItem}>
                  <Text style={styles.summaryLabel}>{t('installmentValue')}</Text>
                  <Text style={styles.summaryValue}>{formatCurrency(contract.valorParcela)}</Text>
                </View>
              </View>

              <View style={styles.statRow}>
                <View style={styles.statItem}>
                  <Text style={styles.statLabel}>{t('paidInstallmentsLabel')}</Text>
                  <Text style={styles.statValue}>{progress.paid} / {progress.total}</Text>
                </View>
                <View style={styles.statItem}>
                  <Text style={styles.statLabel}>{t('remainingInstallmentsLabel')}</Text>
                  <Text style={styles.statValue}>{progress.remaining}</Text>
                </View>
              </View>

              <View style={styles.statRow}>
                <View style={styles.statItem}>
                  <Text style={styles.statLabel}>{t('amountReceived')}</Text>
                  <Text style={[styles.statValue, styles.statValueReceived]}>
                    {formatCurrency(progress.valorRecebido)}
                  </Text>
                </View>
                <View style={styles.statItem}>
                  <Text style={styles.statLabel}>{t('remainingAmount')}</Text>
                  <Text style={[styles.statValue, progress.valorRestante > 0 && styles.statValueDebt]}>
                    {formatCurrency(progress.valorRestante)}
                  </Text>
                </View>
              </View>

              {dueLabel && (
                <View style={styles.dueRow}>
                  <Ionicons
                    name="calendar-outline"
                    size={16}
                    color={contract.proximoVencimento && isOverdue(contract.proximoVencimento) ? '#EF4444' : '#9CA3AF'}
                  />
                  <Text
                    style={[
                      styles.dueText,
                      contract.proximoVencimento && isOverdue(contract.proximoVencimento) && styles.dueTextOverdue,
                    ]}
                  >
                    {dueLabel}
                  </Text>
                </View>
              )}

              <View style={styles.progressBarContainer}>
                <View style={styles.progressBar}>
                  <View style={[styles.progressFill, { width: `${progress.percent}%` }]} />
                </View>
                <Text style={styles.progressPercent}>{progress.percent}%</Text>
              </View>
            </View>
          )}

          {isLoading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color="#8B5CF6" />
              <Text style={styles.loadingText}>{t('loading')}</Text>
            </View>
          ) : sortedPayments.length === 0 ? (
            <View style={styles.emptyState}>
              <Ionicons name="receipt-outline" size={48} color="#6B7280" />
              <Text style={styles.emptyTitle}>{t('noPayments')}</Text>
              <Text style={styles.emptySubtitle}>{t('noPaymentsRecorded')}</Text>
            </View>
          ) : (
            <ScrollView style={styles.scrollContent} showsVerticalScrollIndicator={false}>
              <Text style={styles.paymentsListTitle}>{t('paymentsList')}</Text>
              {sortedPayments.map((payment) => {
                const charge = charges.find(item => item.id === payment.chargeId);
                const dueDate = charge?.dataVencimento;
                const delayDays = dueDate
                  ? getPaymentDelayDays(dueDate, payment.dataPagamento)
                  : 0;
                const paidAt = parseToLocalDate(payment.dataPagamento);
                const canUndo = payment.id === latestPaymentId;

                return (
                  <View key={payment.id} style={styles.paymentCard}>
                    <View style={styles.paymentTop}>
                      <View style={styles.paymentLeft}>
                        <View style={styles.paymentIcon}>
                          <Ionicons name="checkmark-circle" size={20} color="#10B981" />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.paymentDate}>
                            {formatShortDate(payment.dataPagamento)}
                            {' • '}
                            {paidAt.toLocaleTimeString('pt-BR', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </Text>
                          <View style={styles.statusBadge}>
                            <Text style={styles.statusBadgeText}>{t('statusPaidCharge')}</Text>
                          </View>
                        </View>
                      </View>
                      <Text style={styles.paymentValue}>{formatCurrency(payment.valor)}</Text>
                    </View>

                    <View style={styles.detailsGrid}>
                      {dueDate && (
                        <View style={styles.detailItem}>
                          <Text style={styles.detailLabel}>{t('dueDateLabel')}</Text>
                          <Text style={styles.detailValue}>{formatShortDate(dueDate)}</Text>
                        </View>
                      )}
                      <View style={styles.detailItem}>
                        <Text style={styles.detailLabel}>{t('delayLabel')}</Text>
                        <Text
                          style={[
                            styles.detailValue,
                            delayDays > 0 ? styles.delayValue : styles.onTimeValue,
                          ]}
                        >
                          {delayDays > 0
                            ? t('delayDays', { days: delayDays })
                            : t('onTimePayment')}
                        </Text>
                      </View>
                      {charge?.parcela && charge?.totalParcelas && (
                        <View style={styles.detailItem}>
                          <Text style={styles.detailLabel}>{t('installments')}</Text>
                          <Text style={styles.detailValue}>
                            {charge.parcela}/{charge.totalParcelas}
                          </Text>
                        </View>
                      )}
                    </View>

                    {canUndo && (
                      <TouchableOpacity
                        style={styles.undoButton}
                        onPress={() => handleUndo(payment)}
                      >
                        <Ionicons name="arrow-undo-outline" size={16} color="#F59E0B" />
                        <Text style={styles.undoButtonText}>{t('undoPayment')}</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                );
              })}
            </ScrollView>
          )}

          <View style={styles.modalFooter}>
            <TouchableOpacity style={styles.closeButtonFooter} onPress={onClose}>
              <Text style={styles.closeButtonText}>{t('close')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>

      <ConfirmDialog
        visible={dialogVisible}
        title={dialogConfig?.title || ''}
        message={dialogConfig?.message || ''}
        onConfirm={async () => {
          await dialogConfig?.onConfirm();
        }}
        onCancel={() => setDialogVisible(false)}
        destructive={dialogConfig?.destructive}
      />
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.7)",
    justifyContent: "center",
    alignItems: "center",
  },
  modalContent: {
    backgroundColor: "#0B1329",
    borderRadius: 24,
    width: "90%",
    maxHeight: "85%",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.1)",
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(255, 255, 255, 0.05)",
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
  },
  headerIcon: {
    backgroundColor: "rgba(139, 92, 246, 0.15)",
    borderRadius: 12,
    padding: 8,
  },
  modalTitle: {
    color: "#FFFFFF",
    fontSize: 18,
    fontWeight: "700",
  },
  clientName: {
    color: "#9CA3AF",
    fontSize: 12,
    marginTop: 2,
  },
  closeButton: {
    padding: 8,
  },
  statsSection: {
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.05)',
  },
  sectionTitle: {
    color: '#9CA3AF',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.5,
    marginBottom: 12,
    textTransform: 'uppercase',
  },
  summaryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 16,
  },
  summaryItem: {
    width: '47%',
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
  },
  summaryLabel: {
    color: '#6B7280',
    fontSize: 10,
    fontWeight: '600',
    marginBottom: 4,
  },
  summaryValue: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  profitColor: {
    color: '#10B981',
  },
  statRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  statItem: {
    flex: 1,
  },
  statLabel: {
    color: '#6B7280',
    fontSize: 12,
    marginBottom: 4,
  },
  statValue: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '700',
  },
  statValueDebt: {
    color: '#EF4444',
  },
  statValueReceived: {
    color: '#3B82F6',
  },
  dueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  dueText: {
    color: '#9CA3AF',
    fontSize: 13,
    fontWeight: '600',
  },
  dueTextOverdue: {
    color: '#EF4444',
  },
  progressBarContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  progressBar: {
    flex: 1,
    height: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#10B981',
    borderRadius: 4,
  },
  progressPercent: {
    color: '#10B981',
    fontSize: 14,
    fontWeight: '700',
    minWidth: 40,
  },
  scrollContent: {
    padding: 20,
    maxHeight: "40%",
  },
  paymentsListTitle: {
    color: '#9CA3AF',
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 12,
    textTransform: 'uppercase',
  },
  loadingContainer: {
    padding: 40,
    alignItems: "center",
  },
  loadingText: {
    color: "#9CA3AF",
    fontSize: 14,
    marginTop: 12,
  },
  emptyState: {
    padding: 40,
    alignItems: "center",
  },
  emptyTitle: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "600",
    marginTop: 12,
  },
  emptySubtitle: {
    color: "#6B7280",
    fontSize: 13,
    marginTop: 4,
    textAlign: 'center',
  },
  paymentCard: {
    backgroundColor: "rgba(255, 255, 255, 0.03)",
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.05)",
  },
  paymentTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 12,
  },
  paymentLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
    marginRight: 8,
  },
  paymentIcon: {
    backgroundColor: "rgba(16, 185, 129, 0.15)",
    borderRadius: 10,
    padding: 6,
  },
  paymentDate: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "600",
  },
  statusBadge: {
    alignSelf: 'flex-start',
    marginTop: 4,
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  statusBadgeText: {
    color: '#10B981',
    fontSize: 11,
    fontWeight: '700',
  },
  paymentValue: {
    color: "#10B981",
    fontSize: 15,
    fontWeight: "700",
  },
  detailsGrid: {
    gap: 6,
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.05)',
  },
  detailItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  detailLabel: {
    color: '#6B7280',
    fontSize: 12,
    fontWeight: '600',
  },
  detailValue: {
    color: '#D1D5DB',
    fontSize: 12,
    fontWeight: '600',
  },
  delayValue: {
    color: '#EF4444',
  },
  onTimeValue: {
    color: '#10B981',
  },
  undoButton: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: 'rgba(245, 158, 11, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.25)',
  },
  undoButtonText: {
    color: '#F59E0B',
    fontSize: 13,
    fontWeight: '700',
  },
  modalFooter: {
    padding: 20,
    borderTopWidth: 1,
    borderTopColor: "rgba(255, 255, 255, 0.05)",
  },
  closeButtonFooter: {
    backgroundColor: "rgba(139, 92, 246, 0.15)",
    borderRadius: 12,
    padding: 14,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(139, 92, 246, 0.3)",
  },
  closeButtonText: {
    color: "#8B5CF6",
    fontSize: 15,
    fontWeight: "600",
  },
});
