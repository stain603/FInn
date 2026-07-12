import { Customer } from '../types/customer';
import { Contract } from '../types/contract';

export interface ChargeContactInfo {
  customerName: string;
  customerPhone: string;
}

export function getContactForContract(
  customers: Customer[],
  contract: Contract
): ChargeContactInfo {
  const customer = customers.find(c => c.id === contract.customerId);
  return {
    customerName: customer?.nome ?? '',
    customerPhone: customer?.telefone ?? '',
  };
}

export function getCustomerName(
  customers: Customer[],
  contract: Contract
): string {
  return getContactForContract(customers, contract).customerName;
}
