import React, { useState, useCallback, useMemo } from "react";
import { 
  View, 
  Text, 
  StyleSheet, 
  SectionList, 
  TextInput, 
  TouchableOpacity, 
  StatusBar,
  Modal,
  KeyboardAvoidingView,
  Platform,
  ScrollView
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import CardCliente from "../../components/card-client/Card-client";
import PaymentHistoryModal from "../../components/payment-history-modal/PaymentHistoryModal";
import MarkPaymentModal from "../../components/mark-payment-modal";
import ConfirmDialog from "../../components/base/confirm-dialog";
import LoadingView from "../../components/base/loading-view";
import FeedbackBanner from "../../components/base/feedback-banner";
import RefreshDataButton from "../../components/base/refresh-data-button";
import { useApp } from "@/contexts/AppContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { Client } from "@/types";
import { useCurrencyInput } from "@/hooks/useCurrencyInput";
import { formatCurrency, validateParcelasJaPagas, validateContractFinancials, toDateInputValue, parseDateInputValue, canRegisterPayment, getContractSettlementDate } from "@/services/financialMetrics";
import { formatPhoneInput, validatePhone, phoneMatchesSearch } from "@/utils/phoneUtils";
import { triggerSuccessFeedback } from "@/utils/feedbackUtils";

type StatusFilter = 'all' | 'ativo' | 'atrasado' | 'quitado';

export default function Costumer() {
  const { clients, contracts, addClient, deleteClient, updateClient, renewContract, registerClientPayments, payments, isLoading, loadError, refreshData } = useApp();
  const { t } = useLanguage();
  const [busca, setBusca] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [quitadosExpanded, setQuitadosExpanded] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [modalVisivel, setModalVisivel] = useState(false);
  const [paymentHistoryVisible, setPaymentHistoryVisible] = useState(false);
  const [markPaymentVisible, setMarkPaymentVisible] = useState(false);
  const [paymentTargetClient, setPaymentTargetClient] = useState<Client | null>(null);
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [isEditMode, setIsEditMode] = useState(false);
  const [isRenewMode, setIsRenewMode] = useState(false);
  const [renewSourceContractId, setRenewSourceContractId] = useState<string | null>(null);
  const [dialogVisible, setDialogVisible] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [dialogConfig, setDialogConfig] = useState<{
    title: string;
    message: string;
    onConfirm: () => void;
    destructive?: boolean;
  } | null>(null);
  
  // ================= STATES DO FORMULÁRIO =================
  const [nome, setNome] = useState("");
  const [telefone, setTelefone] = useState("");
  const [endereco, setEndereco] = useState("");
  const valorEmprestadoInput = useCurrencyInput();
  const valorTotalReceberInput = useCurrencyInput();
  const valorParcelaInput = useCurrencyInput();
  const [frequencia, setFrequencia] = useState<"Diário" | "Semanal" | "Mensal" | "Anual">("Mensal");
  const [parcelasJaPagas, setParcelasJaPagas] = useState("0");
  const [proximoVencimento, setProximoVencimento] = useState("");
  const [observacao, setObservacao] = useState("");

  const contratosAtivosCount = useMemo(
    () => contracts.filter(contract => contract.status !== 'quitado' && contract.status !== 'cancelado').length,
    [contracts]
  );

  const contratosAtivos = useMemo(
    () => contracts.filter(contract => contract.status !== 'quitado' && contract.status !== 'cancelado'),
    [contracts]
  );

  const contratosQuitados = useMemo(
    () => contracts.filter(contract => contract.status === 'quitado'),
    [contracts]
  );

  const matchesSearch = useCallback((cliente: Client, query: string) => {
    if (!query) return true;
    const normalizedQuery = query.trim().toLowerCase();
    return (
      cliente.nome.toLowerCase().includes(normalizedQuery) ||
      phoneMatchesSearch(cliente.telefone, busca) ||
      (cliente.observacao?.toLowerCase().includes(normalizedQuery) ?? false)
    );
  }, [busca]);

  const clientesAtivosFiltrados = useMemo(() => {
    if (statusFilter === 'quitado') return [];

    const activeIds = new Set(contratosAtivos.map(c => c.id));

    return clients.filter(cliente => {
      if (!activeIds.has(cliente.id)) return false;
      const matchesStatus = statusFilter === 'all' || cliente.status === statusFilter;
      return matchesSearch(cliente, busca) && matchesStatus;
    });
  }, [clients, contratosAtivos, busca, statusFilter, matchesSearch]);

  const contratosQuitadosFiltrados = useMemo(() => {
    const settledIds = new Set(contratosQuitados.map(c => c.id));
    return clients.filter(cliente => settledIds.has(cliente.id) && matchesSearch(cliente, busca));
  }, [clients, contratosQuitados, busca, matchesSearch]);

  const listSections = useMemo(() => {
    if (statusFilter === 'quitado') {
      return [{ key: 'settled' as const, data: contratosQuitadosFiltrados }];
    }

    return [
      { key: 'active' as const, data: clientesAtivosFiltrados },
      {
        key: 'settled' as const,
        data: quitadosExpanded ? contratosQuitadosFiltrados : [],
      },
    ];
  }, [statusFilter, clientesAtivosFiltrados, contratosQuitadosFiltrados, quitadosExpanded]);

  const handleDeleteClient = useCallback(async (clientId: string) => {
    await deleteClient(clientId);
  }, [deleteClient]);

  const handleViewHistory = useCallback((client: Client) => {
    setSelectedClient(client);
    setPaymentHistoryVisible(true);
  }, []);

  const handleAdicionarCliente = async () => {
    // Validation
    if (!nome.trim()) {
      setDialogConfig({
        title: t('error'),
        message: t('nameRequired'),
        onConfirm: () => setDialogVisible(false),
      });
      setDialogVisible(true);
      return;
    }
    if (!telefone.trim()) {
      setDialogConfig({
        title: t('error'),
        message: t('phoneRequired'),
        onConfirm: () => setDialogVisible(false),
      });
      setDialogVisible(true);
      return;
    }
    if (!valorEmprestadoInput.value || valorEmprestadoInput.getNumericValue() <= 0) {
      setDialogConfig({
        title: t('error'),
        message: t('loanAmountRequired'),
        onConfirm: () => setDialogVisible(false),
      });
      setDialogVisible(true);
      return;
    }
    if (!valorTotalReceberInput.value || valorTotalReceberInput.getNumericValue() <= 0) {
      setDialogConfig({
        title: t('error'),
        message: t('totalReceiveAmountRequired'),
        onConfirm: () => setDialogVisible(false),
      });
      setDialogVisible(true);
      return;
    }
    if (!valorParcelaInput.value || valorParcelaInput.getNumericValue() <= 0) {
      setDialogConfig({
        title: t('error'),
        message: t('installmentAmountRequired'),
        onConfirm: () => setDialogVisible(false),
      });
      setDialogVisible(true);
      return;
    }

    if (!validatePhone(telefone)) {
      setDialogConfig({
        title: t('error'),
        message: t('invalidPhone'),
        onConfirm: () => setDialogVisible(false),
      });
      setDialogVisible(true);
      return;
    }

    const valorEmprestado = valorEmprestadoInput.getNumericValue();
    const valorTotalReceber = valorTotalReceberInput.getNumericValue();
    const valorParcela = valorParcelaInput.getNumericValue();

    const contractError = validateContractFinancials(
      valorEmprestado,
      valorTotalReceber,
      valorParcela
    );

    if (contractError === 'totalLessThanLoan') {
      setDialogConfig({
        title: t('error'),
        message: t('totalLessThanLoan'),
        onConfirm: () => setDialogVisible(false),
      });
      setDialogVisible(true);
      return;
    }

    if (contractError === 'installmentTooHigh') {
      setDialogConfig({
        title: t('error'),
        message: t('installmentTooHigh'),
        onConfirm: () => setDialogVisible(false),
      });
      setDialogVisible(true);
      return;
    }

    if (contractError === 'installmentRemainder') {
      setDialogConfig({
        title: t('error'),
        message: t('installmentRemainder'),
        onConfirm: () => setDialogVisible(false),
      });
      setDialogVisible(true);
      return;
    }

    const parcelasTotaisPreview = Math.floor(valorTotalReceber / valorParcela);
    const parcelasJaPagasNum = parseInt(parcelasJaPagas, 10) || 0;
    const parcelasError = validateParcelasJaPagas(parcelasJaPagasNum, parcelasTotaisPreview);

    if (parcelasError === 'negative') {
      setDialogConfig({
        title: t('error'),
        message: t('paidInstallmentsNegative'),
        onConfirm: () => setDialogVisible(false),
      });
      setDialogVisible(true);
      return;
    }
    if (parcelasError === 'exceedsTotal') {
      setDialogConfig({
        title: t('error'),
        message: t('paidInstallmentsExceedsTotal', { total: parcelasTotaisPreview }),
        onConfirm: () => setDialogVisible(false),
      });
      setDialogVisible(true);
      return;
    }

    setIsSaving(true);

    try {
      if (isRenewMode && renewSourceContractId) {
        await renewContract(renewSourceContractId, {
          valorEmprestado,
          valorTotalReceber,
          valorParcela,
          frequencia,
          dataInicio: new Date().toISOString(),
        });
        await triggerSuccessFeedback();
        setFeedbackMessage(t('contractRenewed'));
      } else if (isEditMode && selectedClient) {
        const updatedClient: Client = {
          ...selectedClient,
          nome,
          telefone,
          endereco: endereco || undefined,
          valorEmprestado,
          valorTotalReceber,
          valorParcela,
          parcelasJaPagas: parcelasJaPagasNum,
          frequencia,
          observacao: observacao || undefined,
          proximoVencimento: proximoVencimento
            ? parseDateInputValue(proximoVencimento)
            : selectedClient.proximoVencimento,
        };

        await updateClient(updatedClient);
        await triggerSuccessFeedback();
        setFeedbackMessage(t('clientUpdated'));
      } else {
        const novoCliente: Client = {
          id: Date.now().toString(),
          nome,
          telefone,
          endereco: endereco || undefined,
          valorEmprestado,
          valorTotalReceber,
          valorParcela,
          parcelasJaPagas: parcelasJaPagasNum,
          frequencia,
          observacao: observacao || undefined,
          dataInicio: new Date().toISOString(),
          dataTermino: new Date().toISOString(),
          proximoVencimento: new Date().toISOString(),
          lucroEsperado: 0,
          valorRecebido: 0,
          saldoDevedor: 0,
          parcelasTotais: 0,
          parcelasPagas: 0,
          parcelasRestantes: 0,
          status: 'ativo',
          historicoPagamentos: [],
        };

        await addClient(novoCliente);
        await triggerSuccessFeedback();
        setFeedbackMessage(t('contractCreated'));
      }

      resetForm();
      setModalVisivel(false);
    } catch (error: any) {
      setDialogConfig({
        title: t('error'),
        message: error.message || t('error'),
        onConfirm: () => setDialogVisible(false),
      });
      setDialogVisible(true);
    } finally {
      setIsSaving(false);
    }
  };

  const resetForm = () => {
    setNome("");
    setTelefone("");
    setEndereco("");
    valorEmprestadoInput.onChangeText('');
    valorTotalReceberInput.onChangeText('');
    valorParcelaInput.onChangeText('');
    setFrequencia("Mensal");
    setParcelasJaPagas("0");
    setProximoVencimento("");
    setObservacao("");
    setIsEditMode(false);
    setIsRenewMode(false);
    setRenewSourceContractId(null);
    setSelectedClient(null);
  };

  const handleRenovarContrato = useCallback((client: Client) => {
    setSelectedClient(client);
    setIsRenewMode(true);
    setIsEditMode(false);
    setRenewSourceContractId(client.id);
    setNome(client.nome);
    setTelefone(client.telefone);
    setEndereco(client.endereco || "");
    setObservacao(client.observacao || "");
    valorEmprestadoInput.onChangeText('');
    valorTotalReceberInput.onChangeText('');
    valorParcelaInput.onChangeText('');
    setFrequencia("Mensal");
    setParcelasJaPagas("0");
    setProximoVencimento("");
    setModalVisivel(true);
  }, [valorEmprestadoInput, valorTotalReceberInput, valorParcelaInput]);

  const handleEditarCliente = (client: Client) => {
    setSelectedClient(client);
    setIsEditMode(true);
    setIsRenewMode(false);
    setRenewSourceContractId(null);
    setNome(client.nome);
    setTelefone(client.telefone);
    setEndereco(client.endereco || "");
    valorEmprestadoInput.onChangeText(formatCurrency(client.valorEmprestado));
    valorTotalReceberInput.onChangeText(formatCurrency(client.valorTotalReceber));
    valorParcelaInput.onChangeText(formatCurrency(client.valorParcela));
    setFrequencia(client.frequencia);
    setParcelasJaPagas(String(client.parcelasJaPagas ?? 0));
    setProximoVencimento(
      client.proximoVencimento ? toDateInputValue(client.proximoVencimento) : toDateInputValue(new Date().toISOString())
    );
    setObservacao(client.observacao || "");
    setModalVisivel(true);
  };

  const handleExcluirCliente = (id: string, nome: string) => {
    setDialogConfig({
      title: t('confirmDelete'),
      message: t('deleteClientMessage', { name: nome }),
      onConfirm: async () => {
        try {
          await deleteClient(id);
          setDialogVisible(false);
          await triggerSuccessFeedback();
          setFeedbackMessage(t('clientDeleted'));
        } catch (error) {
          setDialogConfig({
            title: t('error'),
            message: t('deleteError'),
            onConfirm: () => setDialogVisible(false),
          });
          setDialogVisible(true);
          throw error;
        }
      },
      destructive: true,
    });
    setDialogVisible(true);
  };

  const handleMarcarPagamentoRapido = (client: Client) => {
    const contract = contracts.find(c => c.id === client.id);
    if (!contract || !canRegisterPayment(contract)) {
      setDialogConfig({
        title: t('error'),
        message: t('contractFullyPaid'),
        onConfirm: () => setDialogVisible(false),
      });
      setDialogVisible(true);
      return;
    }

    setPaymentTargetClient(client);
    setMarkPaymentVisible(true);
  };

  const handleConfirmMarkPayments = async (count: number) => {
    if (!paymentTargetClient) return;

    try {
      const registered = await registerClientPayments(paymentTargetClient.id, count);
      await triggerSuccessFeedback();
      setFeedbackMessage(
        registered > 1
          ? t('paymentsRegisteredCount', { count: registered })
          : t('paymentRegistered')
      );
      setMarkPaymentVisible(false);
      setPaymentTargetClient(null);
    } catch (error: any) {
      setDialogConfig({
        title: t('error'),
        message: error?.message || t('paymentError'),
        onConfirm: () => setDialogVisible(false),
      });
      setDialogVisible(true);
      throw error;
    }
  };

  const renderClientCard = useCallback((item: Client) => (
    <CardCliente 
      nome={item.nome}
      telefone={item.telefone}
      endereco={item.endereco}
      valorEmprestado={formatCurrency(item.valorEmprestado)}
      valorTotalReceber={formatCurrency(item.valorTotalReceber)}
      valorParcela={formatCurrency(item.valorParcela)}
      frequencia={item.frequencia}
      observacao={item.observacao}
      lucroEsperado={item.lucroEsperado}
      valorRecebido={item.valorRecebido}
      parcelasTotais={item.parcelasTotais}
      parcelasPagas={item.parcelasPagas}
      parcelasRestantes={item.parcelasRestantes}
      saldoDevedor={item.saldoDevedor}
      proximoVencimento={item.proximoVencimento}
      dataInicio={item.dataInicio}
      dataQuitacao={getContractSettlementDate(
        contracts.find(c => c.id === item.id) ?? item,
        payments
      ) ?? undefined}
      status={item.status}
      onDelete={() => handleExcluirCliente(item.id, item.nome)}
      onEdit={() => handleEditarCliente(item)}
      onMarkPayment={() => handleMarcarPagamentoRapido(item)}
      onViewHistory={() => handleViewHistory(item)}
      onRenew={item.status === 'quitado' ? () => handleRenovarContrato(item) : undefined}
    />
  ), [payments, contracts, handleViewHistory, handleRenovarContrato]);

  if (isLoading) {
    return <LoadingView message={t('loading')} backgroundColor="#040814" />;
  }

  if (loadError) {
    return (
      <View style={styles.loadingContainer}>
        <Ionicons name="cloud-offline-outline" size={48} color="#EF4444" />
        <Text style={styles.errorTitle}>{t('error')}</Text>
        <Text style={styles.errorMessage}>{loadError}</Text>
        <TouchableOpacity style={styles.retryButton} onPress={refreshData}>
          <Text style={styles.retryButtonText}>{t('loadErrorRetry')}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const statusFilters: { key: StatusFilter; label: string }[] = [
    { key: 'all', label: t('filterAll') },
    { key: 'ativo', label: t('filterActive') },
    { key: 'atrasado', label: t('filterOverdue') },
    { key: 'quitado', label: t('filterPaid') },
  ];
  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />
      
      {/* Cabeçalho */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.title}>{t('myClients')}</Text>
          <Text style={styles.subtitle}>{contratosAtivosCount} {t('activeContracts')}</Text>
        </View>
        <View style={styles.headerActions}>
          <RefreshDataButton compact />
          <TouchableOpacity 
            style={styles.addButton} 
            activeOpacity={0.7}
            onPress={() => { resetForm(); setModalVisivel(true); }}
          >
            <Ionicons name="add" size={24} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      </View>

      {/* Busca */}
      <FeedbackBanner
        visible={!!feedbackMessage}
        message={feedbackMessage || ''}
        onHide={() => setFeedbackMessage(null)}
      />

      <View style={styles.searchSection}>
        <Ionicons style={styles.searchIcon} name="search" size={18} color="#6B7280" />
        <TextInput
          style={styles.input}
          placeholder={t('searchByNamePhoneOrNotes')}
          placeholderTextColor="#4B5563"
          value={busca}
          onChangeText={setBusca}
        />
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.filterScroll}
        contentContainerStyle={styles.filterScrollContent}
      >
        {statusFilters.map(filter => (
          <TouchableOpacity
            key={filter.key}
            style={[styles.filterChip, statusFilter === filter.key && styles.filterChipActive]}
            onPress={() => setStatusFilter(filter.key)}
          >
            <Text
              style={[styles.filterChipText, statusFilter === filter.key && styles.filterChipTextActive]}
              numberOfLines={1}
            >
              {filter.label}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Lista */}
      <SectionList
        sections={listSections}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => renderClientCard(item)}
        renderSectionHeader={({ section }) => {
          if (section.key !== 'settled' || statusFilter === 'quitado') return null;

          return (
            <TouchableOpacity
              style={styles.settledSectionHeader}
              onPress={() => setQuitadosExpanded(prev => !prev)}
              activeOpacity={0.7}
            >
              <View style={styles.settledSectionTitleRow}>
                <Ionicons name="ribbon" size={18} color="#10B981" />
                <Text style={styles.settledSectionTitle}>{t('settledContracts')}</Text>
                <View style={styles.settledCountBadge}>
                  <Text style={styles.settledCountText}>{contratosQuitados.length}</Text>
                </View>
              </View>
              <Ionicons
                name={quitadosExpanded ? 'chevron-up' : 'chevron-down'}
                size={18}
                color="#6B7280"
              />
            </TouchableOpacity>
          );
        }}
        renderSectionFooter={({ section }) => {
          if (section.key === 'active' && section.data.length === 0 && statusFilter !== 'quitado') {
            return (
              <View style={styles.emptyState}>
                <Ionicons name="people-outline" size={48} color="#6B7280" />
                <Text style={styles.emptyStateTitle}>{t('noClientsFound')}</Text>
                <Text style={styles.emptyStateSubtitle}>
                  {busca ? t('tryAnotherSearch') : t('addFirstClient')}
                </Text>
              </View>
            );
          }

          if (section.key === 'settled' && (statusFilter === 'quitado' || quitadosExpanded) && section.data.length === 0) {
            return (
              <View style={styles.settledEmptyState}>
                <Ionicons name="ribbon-outline" size={32} color="#6B7280" />
                <Text style={styles.emptyStateTitle}>{t('noSettledContracts')}</Text>
                <Text style={styles.emptyStateSubtitle}>{t('noSettledContractsHint')}</Text>
              </View>
            );
          }

          return null;
        }}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={styles.listContainer}
        removeClippedSubviews={true}
        maxToRenderPerBatch={10}
        windowSize={5}
        initialNumToRender={10}
      />

      {/* ==================== MODAL DE CADASTRO ==================== */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={modalVisivel}
        onRequestClose={() => setModalVisivel(false)}
      >
        <KeyboardAvoidingView 
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={styles.modalOverlay}
        >
          <View style={styles.modalContent}>
            
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {isRenewMode ? t('renewContract') : isEditMode ? t('editClient') : t('newContract')}
              </Text>
              <TouchableOpacity onPress={() => { resetForm(); setModalVisivel(false); }} style={styles.closeButton}>
                <Ionicons name="close" size={22} color="#6B7280" />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              
              <Text style={styles.label}>{t('fullName')}</Text>
              <View style={styles.inputContainer}>
                <TextInput 
                  style={styles.modalInput} 
                  placeholder={t('clientNamePlaceholder')} 
                  placeholderTextColor="#4B5563"
                  value={nome}
                  onChangeText={setNome}
                  editable={!isRenewMode}
                />
              </View>

              <Text style={styles.label}>{t('whatsappNumber')}</Text>
              <View style={styles.inputContainer}>
                <TextInput 
                  style={styles.modalInput} 
                  placeholder={t('whatsappPlaceholder')} 
                  placeholderTextColor="#4B5563"
                  keyboardType="phone-pad"
                  value={telefone}
                  onChangeText={(value) => setTelefone(formatPhoneInput(value))}
                  editable={!isRenewMode}
                />
              </View>

              <Text style={styles.label}>{t('address')} <Text style={styles.labelOpcional}>{t('addressOptional')}</Text></Text>
              <View style={styles.inputContainer}>
                <TextInput 
                  style={styles.modalInput} 
                  placeholder={t('addressPlaceholder')} 
                  placeholderTextColor="#4B5563"
                  value={endereco}
                  onChangeText={setEndereco}
                  editable={!isRenewMode}
                />
              </View>

              {/* Grid de Valores lado a lado para economizar espaço */}
              <View style={styles.rowInputs}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>{t('loanAmount')}</Text>
                  <View style={styles.inputContainer}>
                    <TextInput 
                      style={styles.modalInput} 
                      placeholder={t('currencyPlaceholder')} 
                      placeholderTextColor="#4B5563"
                      keyboardType="numeric"
                      value={valorEmprestadoInput.value}
                      onChangeText={valorEmprestadoInput.onChangeText}
                    />
                  </View>
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>{t('totalReceive')}</Text>
                  <View style={styles.inputContainer}>
                    <TextInput 
                      style={styles.modalInput} 
                      placeholder={t('currencyPlaceholder')} 
                      placeholderTextColor="#4B5563"
                      keyboardType="numeric"
                      value={valorTotalReceberInput.value}
                      onChangeText={valorTotalReceberInput.onChangeText}
                    />
                  </View>
                </View>
              </View>

              <View style={styles.rowInputs}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>{t('installmentValue')}</Text>
                  <View style={styles.inputContainer}>
                    <TextInput 
                      style={styles.modalInput} 
                      placeholder={t('currencyPlaceholder')} 
                      placeholderTextColor="#4B5563"
                      keyboardType="numeric"
                      value={valorParcelaInput.value}
                      onChangeText={valorParcelaInput.onChangeText}
                    />
                  </View>
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>{t('paidInstallments')}</Text>
                  <View style={styles.inputContainer}>
                    <TextInput 
                      style={styles.modalInput} 
                      placeholder="0" 
                      placeholderTextColor="#4B5563"
                      keyboardType="number-pad"
                      value={isRenewMode ? "0" : parcelasJaPagas}
                      onChangeText={setParcelasJaPagas}
                      editable={!isRenewMode}
                    />
                  </View>
                </View>
              </View>

              {/* Seletor do Tipo de Frequência de Pagamento */}
              <Text style={styles.label}>{t('paymentFrequency')}</Text>
              <View style={styles.freqContainer}>
                {([
                  { key: 'Diário', label: t('daily') },
                  { key: 'Semanal', label: t('weekly') },
                  { key: 'Mensal', label: t('monthly') },
                  { key: 'Anual', label: t('yearly') }
                ] as const).map((freq) => (
                  <TouchableOpacity
                    key={freq.key}
                    style={[styles.freqOption, frequencia === freq.key && styles.freqOptionActive]}
                    onPress={() => setFrequencia(freq.key)}
                  >
                    <Text style={[styles.freqText, frequencia === freq.key && styles.freqTextActive]}>
                      {freq.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {isEditMode && (
                <>
                  <Text style={styles.label}>{t('nextDueDateField')}</Text>
                  <View style={styles.inputContainer}>
                    <TextInput
                      style={styles.modalInput}
                      placeholder="AAAA-MM-DD"
                      placeholderTextColor="#4B5563"
                      value={proximoVencimento}
                      onChangeText={setProximoVencimento}
                    />
                  </View>
                </>
              )}

              <Text style={styles.label}>{t('observations')}</Text>
              <View style={[styles.inputContainer, styles.textAreaContainer]}>
                <TextInput 
                  style={[styles.modalInput, { textAlignVertical: "top" }]} 
                  placeholder={t('observationsPlaceholder')} 
                  placeholderTextColor="#4B5563"
                  multiline={true}
                  numberOfLines={3}
                  value={observacao}
                  onChangeText={setObservacao}
                  editable={!isRenewMode}
                />
              </View>

              <TouchableOpacity 
                style={[styles.btnSalvar, isSaving && styles.btnSalvarDisabled]}
                activeOpacity={0.8}
                onPress={handleAdicionarCliente}
                disabled={isSaving}
              >
                <Text style={styles.btnSalvarText}>
                  {isSaving ? t('loading') : isRenewMode ? t('renewContract') : isEditMode ? t('save') : t('createAndMountCard')}
                </Text>
              </TouchableOpacity>

            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Payment History Modal */}
      <PaymentHistoryModal
        visible={paymentHistoryVisible}
        onClose={() => setPaymentHistoryVisible(false)}
        payments={selectedClient ? payments.filter(p => p.clienteId === selectedClient.id) : []}
        clientName={selectedClient?.nome || ''}
        contract={selectedClient ? contracts.find(c => c.id === selectedClient.id) : undefined}
        isLoading={isLoading}
      />

      <MarkPaymentModal
        visible={markPaymentVisible}
        onClose={() => {
          setMarkPaymentVisible(false);
          setPaymentTargetClient(null);
        }}
        onConfirm={handleConfirmMarkPayments}
        clientName={paymentTargetClient?.nome || ''}
        contract={
          paymentTargetClient
            ? contracts.find(c => c.id === paymentTargetClient.id)
            : undefined
        }
      />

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

    </View>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    backgroundColor: "#040814",
    justifyContent: "center",
    alignItems: "center",
  },
  loadingText: {
    color: "#FFF",
    fontSize: 16,
  },
  errorTitle: {
    color: '#FFF',
    fontSize: 18,
    fontWeight: '700',
    marginTop: 16,
  },
  errorMessage: {
    color: '#9CA3AF',
    fontSize: 14,
    textAlign: 'center',
    marginTop: 8,
    paddingHorizontal: 24,
  },
  retryButton: {
    marginTop: 20,
    backgroundColor: '#2563EB',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
  },
  retryButtonText: {
    color: '#FFF',
    fontWeight: '700',
  },
  filterScroll: {
    marginBottom: 16,
    flexGrow: 0,
  },
  filterScrollContent: {
    alignItems: 'center',
    paddingVertical: 4,
    paddingRight: 4,
  },
  filterChip: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    minHeight: 38,
    borderRadius: 20,
    backgroundColor: '#0B1329',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    marginRight: 8,
    justifyContent: 'center',
  },
  filterChipActive: {
    backgroundColor: '#2563EB',
    borderColor: '#2563EB',
  },
  filterChipText: {
    color: '#9CA3AF',
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
  },
  filterChipTextActive: {
    color: '#FFFFFF',
  },
  container: { flex: 1, backgroundColor: "#040814", paddingHorizontal: 20, paddingTop: 60 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 24 },
  headerLeft: { flex: 1 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { fontSize: 26, fontWeight: "800", color: "#FFFFFF" },
  subtitle: { fontSize: 13, color: "#6B7280", marginTop: 2 },
  addButton: { backgroundColor: "#2563EB", width: 44, height: 44, borderRadius: 14, justifyContent: "center", alignItems: "center" },
  searchSection: { flexDirection: "row", alignItems: "center", backgroundColor: "#0B1329", borderRadius: 14, paddingHorizontal: 14, marginBottom: 20, borderWidth: 1, borderColor: "rgba(255, 255, 255, 0.06)" },
  searchIcon: { marginRight: 10 },
  input: { flex: 1, paddingVertical: 14, color: "#FFFFFF" },
  listContainer: { paddingBottom: 110 },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 60,
  },
  emptyStateTitle: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '600',
    marginTop: 12,
  },
  emptyStateSubtitle: {
    color: '#6B7280',
    fontSize: 14,
    marginTop: 4,
  },
  settledSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 24,
    marginBottom: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    backgroundColor: 'rgba(16, 185, 129, 0.08)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.2)',
  },
  settledSectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  settledSectionTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  settledCountBadge: {
    backgroundColor: 'rgba(16, 185, 129, 0.2)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  settledCountText: {
    color: '#10B981',
    fontSize: 12,
    fontWeight: '700',
  },
  settledEmptyState: {
    alignItems: 'center',
    paddingVertical: 32,
    marginBottom: 12,
  },
  
  /* STYLES DO MODAL */
  modalOverlay: { flex: 1, backgroundColor: "rgba(4, 8, 20, 0.8)", justifyContent: "flex-end" },
  modalContent: { backgroundColor: "#0B1329", borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 24, paddingTop: 24, paddingBottom: 40, maxHeight: "90%", borderWidth: 1, borderColor: "rgba(255, 255, 255, 0.06)" },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 20 },
  modalTitle: { fontSize: 20, fontWeight: "800", color: "#FFFFFF" },
  closeButton: { backgroundColor: "rgba(255, 255, 255, 0.03)", width: 36, height: 36, borderRadius: 18, justifyContent: "center", alignItems: "center" },
  label: { color: "#9CA3AF", fontSize: 13, fontWeight: "600", marginBottom: 8, marginTop: 4 },
  labelOpcional: { color: "#4B5563", fontSize: 11, fontWeight: "400" },
  inputContainer: { backgroundColor: "#040814", borderRadius: 12, borderWidth: 1, borderColor: "rgba(255, 255, 255, 0.05)", paddingHorizontal: 14, marginBottom: 14 },
  modalInput: { color: "#FFFFFF", paddingVertical: 12, fontSize: 14, width: "100%" },
  rowInputs: { flexDirection: "row", gap: 12 },
  freqContainer: { flexDirection: "row", backgroundColor: "#040814", borderRadius: 12, padding: 4, gap: 4, marginBottom: 14, borderWidth: 1, borderColor: "rgba(255, 255, 255, 0.05)" },
  freqOption: { flex: 1, paddingVertical: 10, alignItems: "center", borderRadius: 8 },
  freqOptionActive: { backgroundColor: "#2563EB" },
  freqText: { color: "#4B5563", fontSize: 12, fontWeight: "700" },
  freqTextActive: { color: "#FFFFFF" },
  textAreaContainer: { paddingVertical: 4 },
  btnSalvar: { backgroundColor: "#2563EB", borderRadius: 14, paddingVertical: 16, alignItems: "center", marginTop: 12 },
  btnSalvarDisabled: { opacity: 0.6 },
  btnSalvarText: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
});
