// Data Models for FinBolso Application

import type { Payment, PaymentHistoryEntry } from './payment';
import type { Contract } from './contract';

export type { Customer } from './customer';
export type {
  Contract,
  ContractWithCustomer,
  ContractFrequency,
  ContractStatus,
} from './contract';
export type { PaymentHistoryEntry, Payment } from './payment';

// Authentication types
export interface User {
  id: string;
  nome: string;
  email: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * View composta para compatibilidade com telas existentes.
 * `id` = identificador do contrato; dados pessoais vêm do customer vinculado.
 */
export interface Client {
  id: string;
  customerId?: string;
  nome: string;
  telefone: string;
  endereco?: string;
  observacao?: string;

  valorEmprestado: number;
  valorTotalReceber: number;
  valorParcela: number;
  parcelasJaPagas?: number;
  frequencia: 'Diário' | 'Semanal' | 'Mensal' | 'Anual';

  dataInicio: string;
  dataTermino: string;
  proximoVencimento: string;

  lucroEsperado: number;
  valorRecebido: number;
  saldoDevedor: number;
  parcelasTotais: number;
  parcelasPagas: number;
  parcelasRestantes: number;

  status: 'ativo' | 'pendente' | 'atrasado' | 'quitado' | 'cancelado';
  historicoPagamentos: PaymentHistoryEntry[];
}

export interface Charge {
  id: string;
  clienteId: string;
  clienteNome: string;
  valor: number;
  dataVencimento: string;
  dataPagamento?: string;
  status: 'pendente' | 'pago' | 'cancelado' | 'em_transito';
  parcela?: number;
  totalParcelas?: number;
  telefone?: string;
}

export interface FinancialMetrics {
  carteiraTotal: number;
  capitalInvestido: number;
  valorEmTransito: number;
  lucroEsperado: number;
  recebidoHoje: number;
  recebidoSemana: number;
  clientesAtivos: number;
  clientesAtrasados: number;
  clientesQuitados: number;
  taxaAdimplencia: number;
}

export interface DashboardData {
  clientesAtrasados: (Charge & { saldoDevedor?: number; diasAtraso?: number })[];
  clientesHoje: Charge[];
  pagosHoje: Payment[];
  listaSemana: Charge[];
  contratosConcluidos: Contract[];
}
