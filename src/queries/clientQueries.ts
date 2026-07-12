import { Customer } from '../types/customer';
import { Contract } from '../types/contract';
import { Client, Charge, Payment } from '../types';
import { mergeClients } from '../models/clientAdapter';
import {
  fetchCustomers,
  upsertCustomer,
  removeCustomer,
} from '../repositories/customerRepository';
import {
  fetchContracts,
  upsertContract,
  removeContract,
} from '../repositories/contractRepository';

export async function queryCustomers(userId: string): Promise<Customer[]> {
  return fetchCustomers(userId);
}

export async function queryContracts(userId: string): Promise<Contract[]> {
  return fetchContracts(userId);
}

export async function queryClients(userId: string): Promise<Client[]> {
  const [customers, contracts] = await Promise.all([
    fetchCustomers(userId),
    fetchContracts(userId),
  ]);
  return mergeClients(customers, contracts);
}

export async function persistCustomer(customer: Customer, userId: string): Promise<void> {
  await upsertCustomer(customer, userId);
}

export async function persistContract(contract: Contract, userId: string): Promise<void> {
  await upsertContract(contract, userId);
}

export async function removeCustomerById(id: string, userId: string): Promise<void> {
  await removeCustomer(id, userId);
}

export async function removeContractById(id: string, userId: string): Promise<void> {
  await removeContract(id, userId);
}

export type { Charge, Payment };
