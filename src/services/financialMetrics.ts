import { Contract, Charge, Payment, FinancialMetrics, Client } from '../types';
import { ChargeContactInfo } from '../models/chargeContact';

export const startOfDay = (date: Date = new Date()): Date => {
  const normalized = new Date(date);
  normalized.setHours(0, 0, 0, 0);
  return normalized;
};

/** Interpreta ISO completo ou YYYY-MM-DD no calendário local do device. */
export const parseToLocalDate = (dateString: string): Date => {
  const trimmed = dateString.trim();
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]);
    const day = Number(dateOnlyMatch[3]);
    return startOfDay(new Date(year, month - 1, day));
  }

  return new Date(trimmed);
};

/** Chave de calendário local (YYYY-MM-DD) — evita bugs de timezone em "hoje". */
export const toLocalDateKey = (dateInput: string | Date): string => {
  const date = typeof dateInput === 'string' ? parseToLocalDate(dateInput) : dateInput;
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export type ContractValidationError =
  | 'totalLessThanLoan'
  | 'installmentTooHigh'
  | 'installmentRemainder';

export const validateContractFinancials = (
  valorEmprestado: number,
  valorTotalReceber: number,
  valorParcela: number
): ContractValidationError | null => {
  if (valorTotalReceber < valorEmprestado) {
    return 'totalLessThanLoan';
  }

  const parcelasTotais = Math.floor(valorTotalReceber / valorParcela);
  if (parcelasTotais < 1) {
    return 'installmentTooHigh';
  }

  const remainder = Math.round((valorTotalReceber - parcelasTotais * valorParcela) * 100) / 100;
  if (remainder > 0.01) {
    return 'installmentRemainder';
  }

  return null;
};

export const isContractSettled = (
  saldoDevedor: number,
  parcelasRestantes: number
): boolean => saldoDevedor <= 0 || parcelasRestantes <= 0;

export const getContractSettlementDate = (
  contract: Contract,
  payments: Payment[]
): string | null => {
  const settled =
    contract.status === 'quitado' ||
    isContractSettled(contract.saldoDevedor ?? 0, contract.parcelasRestantes ?? 0);

  if (!settled) {
    return null;
  }

  const contractPayments = payments.filter(payment => payment.clienteId === contract.id);
  if (contractPayments.length > 0) {
    const sorted = [...contractPayments].sort(
      (a, b) => new Date(b.dataPagamento).getTime() - new Date(a.dataPagamento).getTime()
    );
    return sorted[0].dataPagamento;
  }

  return contract.proximoVencimento || contract.dataTermino || null;
};

export const isContractActive = (contract: Contract): boolean => {
  if (contract.status === 'cancelado') {
    return false;
  }

  const saldoDevedor = contract.saldoDevedor ?? 0;
  const parcelasRestantes = contract.parcelasRestantes ?? 0;
  return saldoDevedor > 0 && parcelasRestantes > 0;
};

export const getContractStatus = (
  contract: Contract,
  options?: {
    saldoDevedor?: number;
    parcelasRestantes?: number;
    proximoVencimento?: string;
  }
): Contract['status'] => {
  if (contract.status === 'cancelado') {
    return 'cancelado';
  }

  const saldoDevedor = options?.saldoDevedor ?? contract.saldoDevedor ?? 0;
  const parcelasRestantes =
    options?.parcelasRestantes ?? contract.parcelasRestantes ?? 0;
  const proximoVencimento = options?.proximoVencimento ?? contract.proximoVencimento;

  if (isContractSettled(saldoDevedor, parcelasRestantes)) {
    return 'quitado';
  }

  if (proximoVencimento && isOverdue(proximoVencimento)) {
    return 'atrasado';
  }

  return 'ativo';
};

// Helper function to get days from payment frequency
export const getDaysFromFrequency = (frequency: "Diário" | "Semanal" | "Mensal" | "Anual"): number => {
  switch (frequency) {
    case 'Diário': return 1;
    case 'Semanal': return 7;
    case 'Mensal': return 30;
    case 'Anual': return 365;
    default: return 30;
  }
};

// Migration function to handle old client data structure
export const migrateLegacyClientData = (legacy: any): Client => {
  const oldFieldNames = legacy.numero !== undefined || legacy.tipoPagamento !== undefined ||
                        legacy.dataCadastro !== undefined || legacy.totalParcelas !== undefined;

  if (!oldFieldNames) {
    const migrated = legacy as Client;
    if (!migrated.customerId) {
      migrated.customerId = migrated.customerId ?? legacy.customerId ?? legacy.id;
    }
    if (!migrated.proximoVencimento && migrated.dataInicio) {
      return calculateContractDetails(migrated) as Client;
    }
    return migrated;
  }

  const contractId = legacy.id;
  const customerId = legacy.customerId ?? contractId;

  return {
    id: contractId,
    customerId,
    nome: legacy.nome,
    telefone: legacy.numero || legacy.telefone || '',
    endereco: legacy.endereco,
    observacao: legacy.observacao,
    valorEmprestado: legacy.valorEmprestado,
    valorTotalReceber: legacy.valorTotalReceber,
    valorParcela: legacy.valorParcela,
    parcelasJaPagas: legacy.parcelasJaPagas ?? 0,
    frequencia: legacy.tipoPagamento || legacy.frequencia || 'Mensal',
    dataInicio: legacy.dataCadastro || legacy.dataInicio || new Date().toISOString(),
    dataTermino: legacy.dataTermino || new Date().toISOString(),
    proximoVencimento: legacy.proximoVencimento || new Date().toISOString(),
    lucroEsperado: legacy.lucroEsperado ?? (legacy.valorTotalReceber - legacy.valorEmprestado),
    valorRecebido: legacy.valorRecebido ?? 0,
    saldoDevedor: legacy.saldoDevedor ?? legacy.valorTotalReceber,
    parcelasTotais: legacy.totalParcelas ?? legacy.parcelasTotais ?? Math.floor(legacy.valorTotalReceber / legacy.valorParcela),
    parcelasPagas: legacy.parcelasPagas ?? 0,
    parcelasRestantes: legacy.parcelasRestantes ?? (legacy.totalParcelas ?? Math.floor(legacy.valorTotalReceber / legacy.valorParcela)),
    status: legacy.status || 'ativo',
    historicoPagamentos: legacy.historicoPagamentos || [],
  };
};

/** @deprecated Use migrateLegacyClientData */
export const migrateClientData = migrateLegacyClientData;

// Check if a date is today (calendário local)
export const isToday = (dateString: string): boolean => {
  return toLocalDateKey(dateString) === toLocalDateKey(new Date());
};

// Check if a date is tomorrow
export const isTomorrow = (dateString: string): boolean => {
  const tomorrow = startOfDay();
  tomorrow.setDate(tomorrow.getDate() + 1);
  return toLocalDateKey(dateString) === toLocalDateKey(tomorrow);
};

// Check if contract was recently created (display-only)
export const isNewContract = (dataInicio: string, daysThreshold = 7): boolean => {
  const start = startOfDay(parseToLocalDate(dataInicio));
  const today = startOfDay();
  const diffDays = Math.floor((today.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
  return diffDays >= 0 && diffDays <= daysThreshold;
};

// Check if a date is overdue
export const isOverdue = (dateString: string): boolean => {
  const date = startOfDay(parseToLocalDate(dateString));
  const today = startOfDay();
  return date.getTime() < today.getTime();
};

// Get days until due date (normalized to start of day)
export const getDaysUntilDue = (dateString: string): number => {
  const date = startOfDay(parseToLocalDate(dateString));
  const today = startOfDay();
  const diffTime = date.getTime() - today.getTime();
  return Math.round(diffTime / (1000 * 60 * 60 * 24));
};

/** Dias de atraso do pagamento em relação ao vencimento (0 se em dia/adiantado). */
export const getPaymentDelayDays = (dueDate: string, paidDate: string): number => {
  const due = startOfDay(parseToLocalDate(dueDate));
  const paid = startOfDay(parseToLocalDate(paidDate));
  const diff = Math.round((paid.getTime() - due.getTime()) / (1000 * 60 * 60 * 24));
  return Math.max(0, diff);
};

export const toDateInputValue = (dateString: string): string => {
  return toLocalDateKey(dateString);
};

export const parseDateInputValue = (value: string): string => {
  const [year, month, day] = value.split('-').map(Number);
  return startOfDay(new Date(year, month - 1, day)).toISOString();
};

export const advanceProximoVencimento = (
  currentDueDate: string,
  frequencia: Contract['frequencia']
): string => {
  const daysPerPeriod = getDaysFromFrequency(frequencia);
  const next = startOfDay(parseToLocalDate(currentDueDate));
  next.setDate(next.getDate() + daysPerPeriod);
  return next.toISOString();
};

export const rewindProximoVencimento = (
  currentDueDate: string,
  frequencia: Contract['frequencia']
): string => {
  const daysPerPeriod = getDaysFromFrequency(frequencia);
  const previous = startOfDay(parseToLocalDate(currentDueDate));
  previous.setDate(previous.getDate() - daysPerPeriod);
  return previous.toISOString();
};

// Human-readable days until due (display-only)
export const formatDaysUntilDueLabel = (dateString: string): string => {
  const days = getDaysUntilDue(dateString);
  if (days < 0) return `Atrasado há ${Math.abs(days)} dias`;
  if (days === 0) return 'Vence hoje';
  if (days === 1) return 'Vence amanhã';
  return `Vence em ${days} dias`;
};

// Check if current month
export const isCurrentMonth = (dateString: string): boolean => {
  const date = parseToLocalDate(dateString);
  const today = new Date();
  return date.getMonth() === today.getMonth() && date.getFullYear() === today.getFullYear();
};

// Clamp parcelas já pagas within valid range [0, parcelasTotais]
export const clampParcelasJaPagas = (parcelasJaPagas: number | undefined, parcelasTotais: number): number => {
  const value = parcelasJaPagas ?? 0;
  return Math.max(0, Math.min(Math.floor(value), parcelasTotais));
};

// Valor recebido antes de qualquer pagamento registrado no app
export const getInitialValorRecebido = (contract: Contract): number => {
  return (contract.parcelasJaPagas ?? 0) * contract.valorParcela;
};

// Calcula a data da próxima parcela pendente com base no início do contrato
export const calculateInitialProximoVencimento = (
  dataInicio: string,
  frequencia: Contract['frequencia'],
  parcelasPagas: number,
  settled: boolean,
  dataTermino: string
): string => {
  if (settled) return dataTermino;

  const daysPerPeriod = getDaysFromFrequency(frequencia);
  const startDate = startOfDay(new Date(dataInicio));
  const nextDueDate = new Date(startDate);
  nextDueDate.setDate(startDate.getDate() + parcelasPagas * daysPerPeriod);
  return nextDueDate.toISOString();
};

export const buildPendingChargeForContract = (
  contract: Contract,
  contact: ChargeContactInfo
): Charge | null => {
  if (!isContractActive(contract) || !contract.proximoVencimento) {
    return null;
  }

  const dueDate = startOfDay(parseToLocalDate(contract.proximoVencimento));

  return {
    id: `${contract.id}-${toLocalDateKey(dueDate)}`,
    clienteId: contract.id,
    clienteNome: contact.customerName,
    valor: contract.valorParcela,
    dataVencimento: dueDate.toISOString(),
    status: 'pendente',
    parcela: (contract.parcelasPagas || 0) + 1,
    totalParcelas: contract.parcelasTotais,
    telefone: contact.customerPhone,
  };
};

/** @deprecated Use buildPendingChargeForContract */
export const buildPendingChargeForClient = buildPendingChargeForContract;

export const canRegisterPayment = (contract: Contract): boolean => {
  if (contract.status === 'cancelado') return false;
  const saldoDevedor = contract.saldoDevedor ?? 0;
  const parcelasRestantes = contract.parcelasRestantes ?? 0;
  return saldoDevedor > 0 && parcelasRestantes > 0;
};

/**
 * Quantidade de parcelas vencidas/em atraso (inclui a que vence hoje).
 * Como o sistema mantém 1 charge pendente por vez, isso é calculado pela
 * distância entre proximoVencimento e hoje + frequência.
 */
export const countDueInstallments = (contract: Contract): number => {
  if (!canRegisterPayment(contract) || !contract.proximoVencimento) {
    return 0;
  }

  const remaining = contract.parcelasRestantes ?? 0;
  if (remaining <= 0) {
    return 0;
  }

  const daysUntil = getDaysUntilDue(contract.proximoVencimento);
  if (daysUntil > 0) {
    return 0;
  }

  const daysPerPeriod = getDaysFromFrequency(contract.frequencia);
  const overdueDays = Math.abs(daysUntil);
  const dueCount = Math.floor(overdueDays / daysPerPeriod) + 1;
  return Math.min(dueCount, remaining);
};

/** Total de parcelas que ainda podem ser registradas no contrato. */
export const countPayableInstallments = (contract: Contract): number => {
  if (!canRegisterPayment(contract)) {
    return 0;
  }
  return contract.parcelasRestantes ?? 0;
};

// Progresso do contrato (fonte única para UI)
export const getInstallmentProgress = (contract: Contract) => {
  const total = contract.parcelasTotais || 0;
  const paid = contract.parcelasPagas || 0;
  const remaining = contract.parcelasRestantes ?? Math.max(0, total - paid);
  const percent = total > 0 ? Math.round((paid / total) * 100) : 0;

  return {
    paid,
    total,
    remaining,
    percent,
    valorRecebido: contract.valorRecebido || 0,
    valorRestante: contract.saldoDevedor || 0,
  };
};

// Valida parcelas já pagas (retorna mensagem de erro ou null)
export const validateParcelasJaPagas = (
  parcelasJaPagas: number,
  parcelasTotais: number
): string | null => {
  if (parcelasJaPagas < 0) return 'negative';
  if (parcelasJaPagas > parcelasTotais) return 'exceedsTotal';
  return null;
};

export const calculateContractDetails = (
  contract: Contract,
  options?: { preserveProximoVencimento?: boolean }
): Contract => {
  const { valorEmprestado, valorTotalReceber, valorParcela, frequencia, dataInicio } = contract;

  const lucroEsperado = valorTotalReceber - valorEmprestado;
  const parcelasTotais = Math.floor(valorTotalReceber / valorParcela);
  const parcelasJaPagas = clampParcelasJaPagas(contract.parcelasJaPagas, parcelasTotais);

  const daysPerPeriod = getDaysFromFrequency(frequencia);
  const startDate = startOfDay(new Date(dataInicio));
  const endDate = new Date(startDate);
  endDate.setDate(startDate.getDate() + parcelasTotais * daysPerPeriod);
  const dataTermino = endDate.toISOString();

  const valorRecebido = parcelasJaPagas * valorParcela;
  const saldoDevedor = Math.max(0, valorTotalReceber - valorRecebido);
  const parcelasPagas = parcelasJaPagas;
  const parcelasRestantes = parcelasTotais - parcelasPagas;
  const settled = isContractSettled(saldoDevedor, parcelasRestantes);

  let proximoVencimento: string;
  if (settled) {
    proximoVencimento = dataTermino;
  } else if (options?.preserveProximoVencimento && contract.proximoVencimento) {
    proximoVencimento = startOfDay(parseToLocalDate(contract.proximoVencimento)).toISOString();
  } else {
    proximoVencimento = calculateInitialProximoVencimento(
      dataInicio,
      frequencia,
      parcelasPagas,
      settled,
      dataTermino
    );
  }

  return {
    ...contract,
    parcelasJaPagas,
    lucroEsperado,
    parcelasTotais,
    dataTermino,
    proximoVencimento,
    saldoDevedor,
    valorRecebido,
    parcelasPagas,
    parcelasRestantes,
    status: getContractStatus(contract, {
      saldoDevedor,
      parcelasRestantes,
      proximoVencimento,
    }),
    historicoPagamentos: contract.historicoPagamentos || [],
  };
};

export const updateContractFinancialStatus = (
  contract: Contract,
  payments: Payment[],
  charges: Charge[] = []
): Contract => {
  const contractPayments = payments.filter(p => p.clienteId === contract.id);
  const initialReceived = getInitialValorRecebido(contract);
  const appPaymentsReceived = contractPayments.reduce((sum, p) => sum + p.valor, 0);
  const paymentChargeIds = new Set(
    contractPayments.map(payment => payment.chargeId).filter(Boolean)
  );
  const paidChargesWithoutPayment = charges
    .filter(
      charge =>
        charge.clienteId === contract.id &&
        charge.status === 'pago' &&
        !paymentChargeIds.has(charge.id)
    )
    .reduce((sum, charge) => sum + (charge.valor || 0), 0);
  const valorRecebido =
    initialReceived + appPaymentsReceived + paidChargesWithoutPayment;

  const parcelasTotais = contract.parcelasTotais || 0;
  const parcelasPagas = Math.min(
    parcelasTotais,
    Math.floor(valorRecebido / contract.valorParcela)
  );
  const parcelasRestantes = parcelasTotais - parcelasPagas;
  const saldoDevedor = Math.max(0, contract.valorTotalReceber - valorRecebido);
  const settled = isContractSettled(saldoDevedor, parcelasRestantes);

  const proximoVencimento = settled
    ? contract.dataTermino
    : contract.proximoVencimento
      ? startOfDay(parseToLocalDate(contract.proximoVencimento)).toISOString()
      : calculateInitialProximoVencimento(
          contract.dataInicio,
          contract.frequencia,
          parcelasPagas,
          false,
          contract.dataTermino
        );

  const sortedPayments = [...contractPayments].sort(
    (a, b) => new Date(a.dataPagamento).getTime() - new Date(b.dataPagamento).getTime()
  );

  const historicoPagamentos = sortedPayments.map((payment, index) => {
    const paidAt = parseToLocalDate(payment.dataPagamento);
    return {
      id: payment.id,
      valor: payment.valor,
      data: toLocalDateKey(paidAt),
      hora: paidAt.toLocaleTimeString('pt-BR', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      }),
      parcelaNumero: (contract.parcelasJaPagas ?? 0) + index + 1,
    };
  });

  return {
    ...contract,
    valorRecebido,
    parcelasPagas,
    parcelasRestantes,
    saldoDevedor,
    proximoVencimento,
    status: getContractStatus(contract, {
      saldoDevedor,
      parcelasRestantes,
      proximoVencimento,
    }),
    historicoPagamentos,
  };
};

/** @deprecated Use updateContractFinancialStatus */
export const updateClientFinancialStatus = updateContractFinancialStatus;

export const applyPaymentToContract = (
  contract: Contract,
  payments: Payment[]
): Contract => {
  const updated = updateContractFinancialStatus(contract, payments);

  if (isContractSettled(updated.saldoDevedor, updated.parcelasRestantes)) {
    return {
      ...updated,
      proximoVencimento: updated.dataTermino,
      status: 'quitado',
    };
  }

  const proximoVencimento = advanceProximoVencimento(
    contract.proximoVencimento,
    contract.frequencia
  );

  return {
    ...updated,
    proximoVencimento,
    status: getContractStatus(contract, {
      saldoDevedor: updated.saldoDevedor,
      parcelasRestantes: updated.parcelasRestantes,
      proximoVencimento,
    }),
  };
};

/** @deprecated Use applyPaymentToContract */
export const applyPaymentToClient = applyPaymentToContract;

/**
 * Recalcula o contrato após remover um pagamento.
 * Usa a data de vencimento da cobrança revertida (quando informada)
 * ou rebobina o próximo vencimento em um período.
 */
export const revertPaymentFromContract = (
  contract: Contract,
  remainingPayments: Payment[],
  options?: { revertedChargeDueDate?: string }
): Contract => {
  const updated = updateContractFinancialStatus(contract, remainingPayments);

  if (isContractSettled(updated.saldoDevedor, updated.parcelasRestantes)) {
    return {
      ...updated,
      proximoVencimento: updated.dataTermino,
      status: 'quitado',
    };
  }

  let proximoVencimento: string;

  if (options?.revertedChargeDueDate) {
    proximoVencimento = startOfDay(parseToLocalDate(options.revertedChargeDueDate)).toISOString();
  } else if (contract.status === 'quitado') {
    proximoVencimento = calculateInitialProximoVencimento(
      contract.dataInicio,
      contract.frequencia,
      updated.parcelasPagas,
      false,
      contract.dataTermino
    );
  } else if (contract.proximoVencimento) {
    proximoVencimento = rewindProximoVencimento(
      contract.proximoVencimento,
      contract.frequencia
    );
  } else {
    proximoVencimento = calculateInitialProximoVencimento(
      contract.dataInicio,
      contract.frequencia,
      updated.parcelasPagas,
      false,
      contract.dataTermino
    );
  }

  return {
    ...updated,
    proximoVencimento,
    status: getContractStatus(contract, {
      saldoDevedor: updated.saldoDevedor,
      parcelasRestantes: updated.parcelasRestantes,
      proximoVencimento,
    }),
  };
};

export const generateChargesForContracts = (
  contracts: Contract[],
  getContact: (contract: Contract) => ChargeContactInfo
): Charge[] => {
  const charges: Charge[] = [];

  contracts.forEach(contract => {
    if (contract.status === 'cancelado') return;
    if (!isContractActive(contract)) return;
    if (!contract.proximoVencimento || !contract.parcelasTotais) return;

    const pendingCharge = buildPendingChargeForContract(contract, getContact(contract));
    if (pendingCharge) {
      charges.push(pendingCharge);
    }
  });

  return charges;
};

/** @deprecated Use generateChargesForContracts */
export const generateChargesForClients = generateChargesForContracts;

export const getOverdueContracts = (contracts: Contract[]): Contract[] => {
  const today = new Date();

  return contracts.filter(contract => {
    if (!isContractActive(contract)) return false;
    if (!contract.proximoVencimento) return false;

    const nextDueDate = new Date(contract.proximoVencimento);
    return nextDueDate < today;
  });
};

/** @deprecated Use getOverdueContracts */
export const getOverdueClients = getOverdueContracts;

// Helper function to parse currency string to number
export const parseCurrencyToNumber = (currencyString: string): number => {
  if (typeof currencyString === 'number') return currencyString;
  const cleaned = currencyString.replace(/[R$\s.]/g, '').replace(',', '.');
  return parseFloat(cleaned) || 0;
};

// Helper function to format number to currency
export const formatCurrency = (value?: number): string => {
  const numValue = value ?? 0;
  return numValue.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
};

// Carteira Total = saldo que ainda falta receber nos contratos atuais
export const carteiraTotal = (contracts: Contract[]): number => {
  return contracts
    .filter(contract => contract.status !== 'cancelado')
    .reduce((sum, contract) => sum + (contract.saldoDevedor || 0), 0);
};

export const capitalInvestido = (contracts: Contract[]): number => {
  return contracts.reduce((sum, c) => sum + (c.valorEmprestado || 0), 0);
};

export const valorEmTransito = (contracts: Contract[]): number => {
  return contracts
    .filter(isContractActive)
    .reduce((sum, c) => sum + (c.saldoDevedor || 0), 0);
};

export const lucroEsperadoTotal = (contracts: Contract[]): number => {
  return contracts.reduce((sum, c) => sum + (c.lucroEsperado || 0), 0);
};

// Calculate Recebido Hoje
// Soma de todos os pagamentos registrados hoje
export const recebidoHoje = (payments: Payment[]): number => {
  return payments
    .filter(p => isToday(p.dataPagamento))
    .reduce((sum, p) => sum + p.valor, 0);
};

// Calculate Recebido na Semana
// Soma de todos os pagamentos nos últimos 7 dias
export const recebidoSemana = (payments: Payment[]): number => {
  const today = new Date();
  const sevenDaysAgo = startOfDay();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

  return payments
    .filter(p => {
      const paymentDate = parseToLocalDate(p.dataPagamento);
      return paymentDate >= sevenDaysAgo && paymentDate <= today;
    })
    .reduce((sum, p) => sum + p.valor, 0);
};

// Calculate Recebido nos últimos 30 dias (display-only)
export const recebidoUltimos30Dias = (payments: Payment[]): number => {
  const today = new Date();
  const thirtyDaysAgo = startOfDay();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  return payments
    .filter(p => {
      const paymentDate = parseToLocalDate(p.dataPagamento);
      return paymentDate >= thirtyDaysAgo && paymentDate <= today;
    })
    .reduce((sum, p) => sum + p.valor, 0);
};

export type ChargeDisplayFilter = 'today' | 'tomorrow' | 'overdue' | 'week';

const getActivePendingCharges = (charges: Charge[], contracts: Contract[]): Charge[] => {
  const activeContractIds = new Set(
    contracts.filter(isContractActive).map(contract => contract.id)
  );

  return charges.filter(
    charge => charge.status === 'pendente' && activeContractIds.has(charge.clienteId)
  );
};

export const getChargeSummary = (charges: Charge[], contracts: Contract[]) => {
  const pending = getActivePendingCharges(charges, contracts);

  return {
    pendentes: pending.length,
    vencidas: pending.filter(charge => isOverdue(charge.dataVencimento)).length,
    hoje: pending.filter(charge => isToday(charge.dataVencimento)).length,
    amanha: pending.filter(charge => isTomorrow(charge.dataVencimento)).length,
  };
};

export const filterPendingChargesByPeriod = (
  charges: Charge[],
  contracts: Contract[],
  filter: ChargeDisplayFilter
): Charge[] => {
  const today = startOfDay();
  const nextWeek = new Date(today);
  nextWeek.setDate(today.getDate() + 7);
  nextWeek.setHours(23, 59, 59, 999);

  const pending = getActivePendingCharges(charges, contracts);

  const filtered = pending.filter(charge => {
    const dueDate = startOfDay(parseToLocalDate(charge.dataVencimento));

    switch (filter) {
      case 'today':
        return isToday(charge.dataVencimento);
      case 'tomorrow':
        return isTomorrow(charge.dataVencimento);
      case 'overdue':
        return isOverdue(charge.dataVencimento);
      case 'week':
        return dueDate.getTime() >= today.getTime() && dueDate.getTime() <= nextWeek.getTime();
      default:
        return true;
    }
  });

  return filtered.sort(
    (a, b) => new Date(a.dataVencimento).getTime() - new Date(b.dataVencimento).getTime()
  );
};

export const groupPaymentsByMonth = (
  payments: Payment[]
): { key: string; label: string; payments: Payment[]; total: number }[] => {
  const sorted = [...payments].sort(
    (a, b) => new Date(b.dataPagamento).getTime() - new Date(a.dataPagamento).getTime()
  );

  const groups = new Map<string, Payment[]>();

  sorted.forEach(payment => {
    const date = parseToLocalDate(payment.dataPagamento);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    const existing = groups.get(key) ?? [];
    existing.push(payment);
    groups.set(key, existing);
  });

  return Array.from(groups.entries()).map(([key, groupPayments]) => {
    const [year, month] = key.split('-');
    const label = new Date(Number(year), Number(month) - 1, 1).toLocaleDateString('pt-BR', {
      month: 'long',
      year: 'numeric',
    });

    return {
      key,
      label: label.charAt(0).toUpperCase() + label.slice(1),
      payments: groupPayments,
      total: groupPayments.reduce((sum, p) => sum + p.valor, 0),
    };
  });
};

// Calculate Clientes Ativos
// Quantidade de contratos ativos (ativo, pendente, atrasado)
export const clientesAtivos = (contracts: Contract[]): number => {
  return contracts.filter(isContractActive).length;
};

export const clientesAtrasados = (contracts: Contract[], charges: Charge[]): number => {
  const overdueContractIds = new Set(
    charges
      .filter(charge => charge.status === 'pendente' && isOverdue(charge.dataVencimento))
      .map(charge => charge.clienteId)
  );

  return contracts.filter(contract => {
    if (!isContractActive(contract)) return false;

    if (overdueContractIds.has(contract.id)) {
      return true;
    }

    return Boolean(contract.proximoVencimento && isOverdue(contract.proximoVencimento));
  }).length;
};

export const clientesQuitados = (contracts: Contract[]): number => {
  return contracts.filter(
    c =>
      c.status !== 'cancelado' &&
      isContractSettled(c.saldoDevedor ?? 0, c.parcelasRestantes ?? 0)
  ).length;
};

export const taxaAdimplencia = (contracts: Contract[], charges: Charge[]): number => {
  const activeContracts = contracts.filter(isContractActive);

  if (activeContracts.length === 0) {
    return 100;
  }

  const atrasados = clientesAtrasados(activeContracts, charges);
  return ((activeContracts.length - atrasados) / activeContracts.length) * 100;
};

export const getContractStatusColor = (contract: Contract, _charges: Charge[]): string => {
  if (contract.status === 'quitado') return '#3B82F6';
  if (contract.status === 'atrasado') return '#EF4444';

  if (contract.proximoVencimento && isToday(contract.proximoVencimento)) {
    return '#F59E0B';
  }

  if (contract.proximoVencimento && isOverdue(contract.proximoVencimento)) {
    return '#EF4444';
  }

  return '#10B981';
};

// Get charge status color
// Returns color based on charge status
export const getChargeStatusColor = (charge: Charge): string => {
  if (charge.status === 'pago') return '#10B981'; // Green - Pago
  if (charge.status === 'cancelado') return '#6B7280'; // Gray - Cancelado
  
  if (isToday(charge.dataVencimento)) {
    return '#F59E0B'; // Yellow - Vence hoje
  }
  
  if (isOverdue(charge.dataVencimento)) {
    return '#EF4444'; // Red - Atrasado
  }
  
  return '#10B981'; // Green - Em dia
};

// Calculate all metrics at once
export const calculateAllMetrics = (
  contracts: Contract[],
  charges: Charge[],
  payments: Payment[]
): FinancialMetrics => {
  return {
    carteiraTotal: carteiraTotal(contracts),
    capitalInvestido: capitalInvestido(contracts),
    valorEmTransito: valorEmTransito(contracts),
    lucroEsperado: lucroEsperadoTotal(contracts),
    recebidoHoje: recebidoHoje(payments),
    recebidoSemana: recebidoSemana(payments),
    clientesAtivos: clientesAtivos(contracts),
    clientesAtrasados: clientesAtrasados(contracts, charges),
    clientesQuitados: clientesQuitados(contracts),
    taxaAdimplencia: taxaAdimplencia(contracts, charges),
  };
};

export const getDashboardData = (
  charges: Charge[],
  payments: Payment[],
  contracts: Contract[]
): {
  clientesAtrasados: (Charge & { saldoDevedor?: number; diasAtraso?: number })[];
  clientesHoje: Charge[];
  pagosHoje: Payment[];
  listaSemana: Charge[];
  contratosConcluidos: Contract[];
} => {
  const today = startOfDay();

  const clientesAtrasados = charges.filter(
    c => c.status === 'pendente' && isOverdue(c.dataVencimento)
  ).map(charge => {
    const contract = contracts.find(c => c.id === charge.clienteId);
    if (!contract || !isContractActive(contract)) return null;

    const dueDate = startOfDay(parseToLocalDate(charge.dataVencimento));
    const diasAtraso = Math.round((today.getTime() - dueDate.getTime()) / (1000 * 60 * 60 * 24));

    return {
      ...charge,
      saldoDevedor: contract?.saldoDevedor,
      diasAtraso,
    };
  }).filter(c => c !== null) as (Charge & { saldoDevedor?: number; diasAtraso?: number })[];

  const deduplicatedAtrasados = clientesAtrasados.filter((charge, index, self) =>
    index === self.findIndex(c => c.clienteId === charge.clienteId)
  );

  const clientesHoje = charges.filter(
    c => {
      const contract = contracts.find(cl => cl.id === c.clienteId);
      if (!contract || !isContractActive(contract)) return false;
      return c.status === 'pendente' && isToday(c.dataVencimento);
    }
  );

  const deduplicatedHoje = clientesHoje.filter((charge, index, self) =>
    index === self.findIndex(c => c.clienteId === charge.clienteId)
  );

  const pagosHoje = payments.filter(p => isToday(p.dataPagamento));

  const nextWeek = new Date(today);
  nextWeek.setDate(today.getDate() + 7);
  nextWeek.setHours(23, 59, 59, 999);

  const listaSemana = charges.filter(
    c => {
      const contract = contracts.find(cl => cl.id === c.clienteId);
      if (!contract || !isContractActive(contract)) return false;
      const dueDate = startOfDay(parseToLocalDate(c.dataVencimento));
      return c.status === 'pendente' && dueDate.getTime() > today.getTime() && dueDate.getTime() <= nextWeek.getTime();
    }
  ).sort((a, b) => parseToLocalDate(a.dataVencimento).getTime() - parseToLocalDate(b.dataVencimento).getTime());

  const deduplicatedSemana = listaSemana.filter((charge, index, self) =>
    index === self.findIndex(c => c.clienteId === charge.clienteId)
  );

  const contratosConcluidos = contracts.filter(
    c =>
      c.status !== 'cancelado' &&
      isContractSettled(c.saldoDevedor ?? 0, c.parcelasRestantes ?? 0)
  );

  return {
    clientesAtrasados: deduplicatedAtrasados,
    clientesHoje: deduplicatedHoje,
    pagosHoje,
    listaSemana: deduplicatedSemana,
    contratosConcluidos,
  };
};
