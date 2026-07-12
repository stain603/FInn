import { PaymentHistoryEntry } from './payment';

export type ContractFrequency = 'Diário' | 'Semanal' | 'Mensal' | 'Anual';

export type ContractStatus = 'ativo' | 'pendente' | 'atrasado' | 'quitado' | 'cancelado';

export interface Contract {
  id: string;
  customerId?: string;
  valorEmprestado: number;
  valorTotalReceber: number;
  valorParcela: number;
  parcelasJaPagas?: number;
  frequencia: ContractFrequency;
  dataInicio: string;
  dataTermino: string;
  proximoVencimento: string;
  lucroEsperado: number;
  valorRecebido: number;
  saldoDevedor: number;
  parcelasTotais: number;
  parcelasPagas: number;
  parcelasRestantes: number;
  status: ContractStatus;
  historicoPagamentos: PaymentHistoryEntry[];
}

/** Contrato enriquecido com dados da pessoa — usado em regras que precisam de nome/telefone. */
export type ContractWithCustomer = Contract & {
  nome: string;
  telefone: string;
};
