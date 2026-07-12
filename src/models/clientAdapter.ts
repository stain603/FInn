import { Customer } from '../types/customer';
import { Contract } from '../types/contract';
import { Client } from '../types';

export function mergeToClient(customer: Customer, contract: Contract): Client {
  return {
    id: contract.id,
    customerId: contract.customerId,
    nome: customer.nome,
    telefone: customer.telefone,
    endereco: customer.endereco,
    observacao: customer.observacao,
    valorEmprestado: contract.valorEmprestado,
    valorTotalReceber: contract.valorTotalReceber,
    valorParcela: contract.valorParcela,
    parcelasJaPagas: contract.parcelasJaPagas,
    frequencia: contract.frequencia,
    dataInicio: contract.dataInicio,
    dataTermino: contract.dataTermino,
    proximoVencimento: contract.proximoVencimento,
    lucroEsperado: contract.lucroEsperado,
    valorRecebido: contract.valorRecebido,
    saldoDevedor: contract.saldoDevedor,
    parcelasTotais: contract.parcelasTotais,
    parcelasPagas: contract.parcelasPagas,
    parcelasRestantes: contract.parcelasRestantes,
    status: contract.status,
    historicoPagamentos: contract.historicoPagamentos,
  };
}

export function splitClient(client: Client): { customer: Customer; contract: Contract } {
  const customerId = client.customerId ?? client.id;

  const customer: Customer = {
    id: customerId,
    nome: client.nome,
    telefone: client.telefone,
    endereco: client.endereco,
    observacao: client.observacao,
  };

  const contract: Contract = {
    id: client.id,
    customerId,
    valorEmprestado: client.valorEmprestado,
    valorTotalReceber: client.valorTotalReceber,
    valorParcela: client.valorParcela,
    parcelasJaPagas: client.parcelasJaPagas,
    frequencia: client.frequencia,
    dataInicio: client.dataInicio,
    dataTermino: client.dataTermino,
    proximoVencimento: client.proximoVencimento,
    lucroEsperado: client.lucroEsperado,
    valorRecebido: client.valorRecebido,
    saldoDevedor: client.saldoDevedor,
    parcelasTotais: client.parcelasTotais,
    parcelasPagas: client.parcelasPagas,
    parcelasRestantes: client.parcelasRestantes,
    status: client.status,
    historicoPagamentos: client.historicoPagamentos,
  };

  return { customer, contract };
}

export function clientToContractWithCustomer(client: Client) {
  const { contract, customer } = splitClient(client);
  return {
    ...contract,
    nome: customer.nome,
    telefone: customer.telefone,
  };
}

export function mergeClients(
  customers: Customer[],
  contracts: Contract[]
): Client[] {
  const customerMap = new Map(customers.map(c => [c.id, c]));

  return contracts
    .map(contract => {
      const customer = customerMap.get(contract.customerId ?? '');
      if (!customer) return null;
      return mergeToClient(customer, contract);
    })
    .filter((client): client is Client => client !== null);
}
