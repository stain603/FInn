import { Charge } from '../types';
import { Customer } from '../types/customer';
import { Contract, ContractFrequency } from '../types/contract';
import { ChargeContactInfo } from '../models/chargeContact';
import {
  buildPendingChargeForContract,
  calculateContractDetails,
} from './financialMetrics';

export interface CreateContractInput {
  customerId: string;
  valorEmprestado: number;
  valorTotalReceber: number;
  valorParcela: number;
  parcelasJaPagas?: number;
  frequencia: ContractFrequency;
  dataInicio: string;
}

export interface RenewContractInput {
  valorEmprestado: number;
  valorTotalReceber: number;
  valorParcela: number;
  frequencia: ContractFrequency;
  dataInicio: string;
}

export function createContract(
  input: CreateContractInput,
  contractId: string
): Contract {
  const draft: Contract = {
    id: contractId,
    customerId: input.customerId,
    valorEmprestado: input.valorEmprestado,
    valorTotalReceber: input.valorTotalReceber,
    valorParcela: input.valorParcela,
    parcelasJaPagas: input.parcelasJaPagas ?? 0,
    frequencia: input.frequencia,
    dataInicio: input.dataInicio,
    dataTermino: input.dataInicio,
    proximoVencimento: input.dataInicio,
    lucroEsperado: 0,
    valorRecebido: 0,
    saldoDevedor: 0,
    parcelasTotais: 0,
    parcelasPagas: 0,
    parcelasRestantes: 0,
    status: 'ativo',
    historicoPagamentos: [],
  };

  return calculateContractDetails(draft);
}

export function generateInitialCharge(
  contract: Contract,
  contact: ChargeContactInfo
): Charge | null {
  return buildPendingChargeForContract(contract, contact);
}

/** Alias reutilizável para geração da cobrança inicial de um contrato. */
export const generateCharges = generateInitialCharge;

export function renewContract(
  settledContract: Contract,
  input: RenewContractInput,
  newContractId: string
): Contract {
  if (settledContract.status !== 'quitado') {
    throw new Error('Apenas contratos quitados podem ser renovados.');
  }

  if (!settledContract.customerId) {
    throw new Error('Contrato sem cliente vinculado.');
  }

  return createContract(
    {
      customerId: settledContract.customerId,
      valorEmprestado: input.valorEmprestado,
      valorTotalReceber: input.valorTotalReceber,
      valorParcela: input.valorParcela,
      parcelasJaPagas: 0,
      frequencia: input.frequencia,
      dataInicio: input.dataInicio,
    },
    newContractId
  );
}

export function buildCreateInputFromClient(
  client: {
    customerId?: string;
    valorEmprestado: number;
    valorTotalReceber: number;
    valorParcela: number;
    parcelasJaPagas?: number;
    frequencia: ContractFrequency;
    dataInicio?: string;
  },
  contractId: string,
  customerId: string
): { contract: Contract; customerId: string; contractId: string } {
  const contract = createContract(
    {
      customerId,
      valorEmprestado: client.valorEmprestado,
      valorTotalReceber: client.valorTotalReceber,
      valorParcela: client.valorParcela,
      parcelasJaPagas: client.parcelasJaPagas ?? 0,
      frequencia: client.frequencia,
      dataInicio: client.dataInicio ?? new Date().toISOString(),
    },
    contractId
  );

  return { contract, customerId, contractId };
}

export function buildCustomerFromClient(client: {
  nome: string;
  telefone: string;
  endereco?: string;
  observacao?: string;
}, customerId: string): Customer {
  return {
    id: customerId,
    nome: client.nome,
    telefone: client.telefone,
    endereco: client.endereco,
    observacao: client.observacao,
  };
}
