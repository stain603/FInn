import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  ReactNode,
  useCallback,
  useMemo,
  useRef,
} from 'react';
import { Client, Charge, Payment, FinancialMetrics, DashboardData } from '../types';
import { Customer } from '../types/customer';
import { Contract } from '../types/contract';
import * as storageService from '../services/storageService';
import { generateId } from '../services/storageService';
import { mergeClients, splitClient } from '../models/clientAdapter';
import { getContactForContract } from '../models/chargeContact';
import {
  generateInitialCharge,
  renewContract as buildRenewedContract,
  buildCreateInputFromClient,
  buildCustomerFromClient,
  RenewContractInput,
} from '../services/contractService';
import { useAuth } from './AuthContext';
import {
  calculateAllMetrics,
  getDashboardData,
  calculateContractDetails,
  updateContractFinancialStatus,
  generateChargesForContracts,
  isContractActive,
  applyPaymentToContract,
  revertPaymentFromContract,
  buildPendingChargeForContract,
  canRegisterPayment,
  countPayableInstallments,
  toLocalDateKey,
} from '../services/financialMetrics';
import { mapSupabaseError } from '../utils/supabaseErrors';

export interface RefreshResult {
  success: boolean;
  error?: string;
}

interface AppContextType {
  customers: Customer[];
  contracts: Contract[];
  clients: Client[];
  charges: Charge[];
  loans: never[];
  payments: Payment[];
  metrics: FinancialMetrics;
  dashboardData: DashboardData;
  isLoading: boolean;
  isRefreshing: boolean;
  loadError: string | null;
  setCharges: React.Dispatch<React.SetStateAction<Charge[]>>;
  setPayments: React.Dispatch<React.SetStateAction<Payment[]>>;
  addClient: (client: Client) => Promise<void>;
  updateClient: (client: Client) => Promise<void>;
  deleteClient: (id: string) => Promise<void>;
  renewContract: (settledContractId: string, input: RenewContractInput) => Promise<void>;
  markChargeAsPaid: (chargeId: string) => Promise<void>;
  registerClientPayment: (clientId: string) => Promise<void>;
  registerClientPayments: (clientId: string, count: number) => Promise<number>;
  undoPayment: (paymentId: string) => Promise<void>;
  refreshSystemData: () => Promise<RefreshResult>;
  refreshData: () => Promise<void>;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

const chargeDueDateKey = (dateString: string) => toLocalDateKey(dateString);

export const AppProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { isAuthenticated } = useAuth();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [charges, setCharges] = useState<Charge[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const chargeGenerationPausedRef = useRef(false);
  const paymentsRef = useRef<Payment[]>([]);
  const chargesRef = useRef<Charge[]>([]);
  const contractsRef = useRef<Contract[]>([]);

  const syncedContracts = useMemo(
    () => contracts.map(contract => updateContractFinancialStatus(contract, payments, charges)),
    [contracts, payments, charges]
  );

  useEffect(() => {
    paymentsRef.current = payments;
  }, [payments]);

  useEffect(() => {
    chargesRef.current = charges;
  }, [charges]);

  useEffect(() => {
    contractsRef.current = syncedContracts;
  }, [syncedContracts]);

  const clients = useMemo(
    () => mergeClients(customers, syncedContracts),
    [customers, syncedContracts]
  );

  const metrics = useMemo(
    () => calculateAllMetrics(syncedContracts, charges, payments),
    [syncedContracts, charges, payments]
  );

  const dashboardData = useMemo(
    () => getDashboardData(charges, payments, syncedContracts),
    [charges, payments, syncedContracts]
  );

  const applyLoadedData = useCallback((
    loadedCustomers: Customer[],
    loadedContracts: Contract[],
    loadedCharges: Charge[],
    loadedPayments: Payment[]
  ) => {
    setCustomers(loadedCustomers);
    setContracts(loadedContracts);
    setCharges(loadedCharges);
    setPayments(loadedPayments);
  }, []);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);

    try {
      await storageService.migrateLocalDataIfNeeded();

      const [{ customers: loadedCustomers, contracts: loadedContracts }, loadedCharges, loadedPayments] =
        await Promise.all([
          storageService.loadCustomersAndContracts(),
          storageService.getCharges(),
          storageService.getPayments(),
        ]);

      applyLoadedData(
        loadedCustomers,
        loadedContracts,
        loadedCharges,
        loadedPayments
      );
    } catch (error) {
      console.error('Error loading data:', error);
      setLoadError(mapSupabaseError(error));
    } finally {
      setIsLoading(false);
    }
  }, [applyLoadedData]);

  useEffect(() => {
    if (isAuthenticated) {
      loadData();
    } else {
      setCustomers([]);
      setContracts([]);
      setCharges([]);
      setPayments([]);
      setLoadError(null);
      setIsLoading(false);
    }
  }, [isAuthenticated, loadData]);

  useEffect(() => {
    if (isLoading || syncedContracts.length === 0 || chargeGenerationPausedRef.current) {
      return;
    }

    let cancelled = false;

    (async () => {
      try {
        const generated = generateChargesForContracts(
          syncedContracts,
          contract => getContactForContract(customers, contract)
        );

        if (generated.length === 0) {
          return;
        }

        const existingCharges = await storageService.getCharges();
        const existingKeys = new Set(
          existingCharges.map(
            charge => `${charge.clienteId}:${chargeDueDateKey(charge.dataVencimento)}`
          )
        );

        const toCreate = generated.filter(
          charge =>
            !existingKeys.has(`${charge.clienteId}:${chargeDueDateKey(charge.dataVencimento)}`)
        );

        let createdAny = false;

        for (const charge of toCreate) {
          if (cancelled) {
            return;
          }

          try {
            const saved = await storageService.saveCharge(charge);
            if (saved) {
              createdAny = true;
            }
          } catch (error) {
            console.warn(
              'Cobrança não gerada para contrato',
              charge.clienteId,
              error
            );
          }
        }

        if (createdAny && !cancelled) {
          const refreshedCharges = await storageService.getCharges();
          setCharges(refreshedCharges);
        }
      } catch (error) {
        console.error('Error generating charges:', error);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [syncedContracts, customers, isLoading]);

  const refreshSystemData = useCallback(async (): Promise<RefreshResult> => {
    setIsRefreshing(true);

    try {
      await storageService.migrateLocalDataIfNeeded();

      const [{ customers: loadedCustomers, contracts: loadedContracts }, loadedCharges, loadedPayments] =
        await Promise.all([
          storageService.loadCustomersAndContracts(),
          storageService.getCharges(),
          storageService.getPayments(),
        ]);

      applyLoadedData(
        loadedCustomers,
        loadedContracts,
        loadedCharges,
        loadedPayments
      );

      return { success: true };
    } catch (error) {
      console.error('Error refreshing data:', error);
      return { success: false, error: mapSupabaseError(error) };
    } finally {
      setIsRefreshing(false);
    }
  }, [applyLoadedData]);

  const refreshData = async () => {
    await loadData();
  };

  const persistInitialCharge = async (contract: Contract, customer: Customer) => {
    if (!isContractActive(contract) || !contract.proximoVencimento) {
      return;
    }

    const contact = getContactForContract([customer], contract);
    const initialCharge = generateInitialCharge(contract, contact);
    if (!initialCharge) {
      return;
    }

    const saved = await storageService.saveCharge(initialCharge);
    if (!saved) {
      return;
    }

    const savedCharges = await storageService.getCharges();
    const persistedCharge = savedCharges.find(
      charge =>
        charge.clienteId === contract.id &&
        chargeDueDateKey(charge.dataVencimento) === chargeDueDateKey(initialCharge.dataVencimento)
    );
    setCharges(prev => [...prev, persistedCharge ?? initialCharge]);
  };

  const syncPendingChargeForContract = async (contract: Contract) => {
    if (!isContractActive(contract)) return;

    const contact = getContactForContract(customers, contract);
    const pendingCharge = buildPendingChargeForContract(contract, contact);
    if (!pendingCharge) return;

    const existingCharges = await storageService.getCharges();
    const contractPending = existingCharges.filter(
      charge => charge.clienteId === contract.id && charge.status === 'pendente'
    );

    let changed = false;

    for (const charge of contractPending) {
      if (chargeDueDateKey(charge.dataVencimento) !== chargeDueDateKey(pendingCharge.dataVencimento)) {
        await storageService.deleteCharge(charge.id);
        changed = true;
      }
    }

    const existingForDueDate = existingCharges.find(
      charge =>
        charge.clienteId === contract.id &&
        charge.status === 'pendente' &&
        chargeDueDateKey(charge.dataVencimento) === chargeDueDateKey(pendingCharge.dataVencimento)
    );

    if (!existingForDueDate) {
      const saved = await storageService.saveCharge(pendingCharge);
      if (saved) {
        changed = true;
      }
    }

    if (changed) {
      const refreshedCharges = await storageService.getCharges();
      setCharges(refreshedCharges);
    }
  };

  const persistContractToStorage = async (
    customer: Customer,
    contract: Contract
  ): Promise<void> => {
    await storageService.saveCustomer(customer);
    await storageService.saveContract(contract);
  };

  const commitContractToState = (customer: Customer, contract: Contract) => {
    setCustomers(prev => [...prev.filter(item => item.id !== customer.id), customer]);
    setContracts(prev => [...prev.filter(item => item.id !== contract.id), contract]);
  };

  const persistContractAndCustomer = async (
    customer: Customer,
    contract: Contract
  ): Promise<void> => {
    await persistContractToStorage(customer, contract);
    commitContractToState(customer, contract);
  };

  const saveInitialChargeForContract = async (
    contract: Contract,
    customer: Customer
  ): Promise<boolean> => {
    if (!isContractActive(contract) || !contract.proximoVencimento) {
      return false;
    }

    const contact = getContactForContract([customer], contract);
    const initialCharge = generateInitialCharge(contract, contact);
    if (!initialCharge) {
      return false;
    }

    return storageService.saveCharge(initialCharge);
  };

  const addClient = async (client: Client) => {
    chargeGenerationPausedRef.current = true;

    try {
      const contractId = storageService.isValidUuid(client.id) ? client.id : generateId();
      const customerId = client.customerId && storageService.isValidUuid(client.customerId)
        ? client.customerId
        : generateId();

      const { contract } = buildCreateInputFromClient(client, contractId, customerId);
      const customer = buildCustomerFromClient(client, customerId);

      await persistContractToStorage(customer, contract);
      await persistInitialCharge(contract, customer);
      commitContractToState(customer, contract);
    } catch (error) {
      throw new Error(mapSupabaseError(error));
    } finally {
      chargeGenerationPausedRef.current = false;
    }
  };

  const renewContract = async (settledContractId: string, input: RenewContractInput) => {
    chargeGenerationPausedRef.current = true;

    try {
      const sourceContract = syncedContracts.find(item => item.id === settledContractId);
      if (!sourceContract) {
        throw new Error('Contrato quitado não encontrado.');
      }

      if (sourceContract.status !== 'quitado') {
        throw new Error('Apenas contratos quitados podem ser renovados.');
      }

      const customerId = sourceContract.customerId;
      if (!customerId) {
        throw new Error('Contrato sem cliente vinculado.');
      }

      const customer = customers.find(item => item.id === customerId);
      if (!customer) {
        throw new Error('Cliente não encontrado.');
      }

      const newContractId = generateId();
      const newContract = buildRenewedContract(sourceContract, input, newContractId);

      await persistContractToStorage(customer, newContract);

      const chargeSaved = await saveInitialChargeForContract(newContract, customer);
      if (!chargeSaved) {
        throw new Error('Não foi possível gerar a cobrança inicial do contrato renovado.');
      }

      commitContractToState(customer, newContract);

      const [loadedCharges] = await Promise.all([storageService.getCharges()]);
      setCharges(loadedCharges);
    } catch (error) {
      throw new Error(mapSupabaseError(error));
    } finally {
      chargeGenerationPausedRef.current = false;
    }
  };

  const updateClient = async (client: Client) => {
    try {
      const customerId =
        client.customerId ??
        contracts.find(item => item.id === client.id)?.customerId;

      if (!customerId) {
        throw new Error('Contrato sem cliente vinculado.');
      }

      const { contract, customer } = splitClient({
        ...client,
        customerId,
      });

      const withDetails = calculateContractDetails(contract, { preserveProximoVencimento: true });
      const updatedContract = updateContractFinancialStatus(withDetails, payments, charges);

      const updatedCustomer: Customer = {
        ...customer,
        nome: client.nome,
        telefone: client.telefone,
        endereco: client.endereco,
        observacao: client.observacao,
      };

      await persistContractAndCustomer(updatedCustomer, updatedContract);

      if (isContractActive(updatedContract)) {
        await syncPendingChargeForContract(updatedContract);
      }
    } catch (error) {
      throw new Error(mapSupabaseError(error));
    }
  };

  const deleteClient = async (id: string) => {
    try {
      const contract = contracts.find(item => item.id === id);
      const customerId = contract?.customerId;

      const contractCharges = charges.filter(charge => charge.clienteId === id);
      for (const charge of contractCharges) {
        await storageService.deleteCharge(charge.id);
      }
      setCharges(prev => prev.filter(charge => charge.clienteId !== id));

      const contractPayments = payments.filter(payment => payment.clienteId === id);
      for (const payment of contractPayments) {
        await storageService.deletePayment(payment.id);
      }
      setPayments(prev => prev.filter(payment => payment.clienteId !== id));

      await storageService.deleteClient(id);
      setContracts(prev => prev.filter(item => item.id !== id));
      if (customerId) {
        setCustomers(prev => prev.filter(item => item.id !== customerId));
      }
    } catch (error) {
      throw new Error(mapSupabaseError(error));
    }
  };

  const markChargeAsPaid = async (chargeId: string) => {
    const charge =
      chargesRef.current.find(item => item.id === chargeId) ??
      charges.find(item => item.id === chargeId);
    if (!charge) {
      throw new Error('Cobrança não encontrada.');
    }

    try {
      const paidAt = new Date().toISOString();
      const updatedCharge: Charge = {
        ...charge,
        status: 'pago',
        dataPagamento: paidAt,
      };

      const saved = await storageService.saveCharge(updatedCharge);
      if (!saved) {
        throw new Error('Não foi possível atualizar a cobrança. Contrato não encontrado.');
      }

      const savedCharges = await storageService.getCharges();
      const persistedCharge =
        savedCharges.find(
          item =>
            item.clienteId === charge.clienteId &&
            chargeDueDateKey(item.dataVencimento) === chargeDueDateKey(charge.dataVencimento)
        ) ?? { ...updatedCharge, id: chargeId };

      const nextCharges = chargesRef.current.map(item =>
        item.clienteId === charge.clienteId &&
        chargeDueDateKey(item.dataVencimento) === chargeDueDateKey(charge.dataVencimento)
          ? { ...updatedCharge, id: persistedCharge.id }
          : item
      );
      chargesRef.current = nextCharges;
      setCharges(nextCharges);

      const payment: Payment = {
        id: generateId(),
        chargeId: persistedCharge.id,
        clienteId: charge.clienteId,
        clienteNome: charge.clienteNome,
        valor: charge.valor,
        dataPagamento: paidAt,
      };

      const paymentSaved = await storageService.savePayment(payment);
      if (!paymentSaved) {
        throw new Error('Não foi possível registrar o pagamento.');
      }

      const nextPayments = [...paymentsRef.current, payment];
      paymentsRef.current = nextPayments;
      setPayments(nextPayments);

      const contract =
        contractsRef.current.find(item => item.id === charge.clienteId) ??
        syncedContracts.find(item => item.id === charge.clienteId);
      if (contract) {
        const updatedContract = applyPaymentToContract(contract, nextPayments);
        await storageService.saveContract(updatedContract);
        setContracts(prev => prev.map(item => (item.id === contract.id ? updatedContract : item)));
        contractsRef.current = contractsRef.current.map(item =>
          item.id === contract.id ? updatedContract : item
        );

        if (isContractActive(updatedContract)) {
          await syncPendingChargeForContract(updatedContract);
          const refreshedCharges = await storageService.getCharges();
          chargesRef.current = refreshedCharges;
          setCharges(refreshedCharges);
        }
      }
    } catch (error) {
      throw new Error(mapSupabaseError(error));
    }
  };

  const ensurePendingChargeForContract = async (contractId: string): Promise<Charge> => {
    const contract = contractsRef.current.find(item => item.id === contractId);
    if (!contract) {
      throw new Error('Contrato não encontrado.');
    }

    if (!canRegisterPayment(contract)) {
      throw new Error('Contrato já quitado.');
    }

    const contact = getContactForContract(customers, contract);

    const pendingCharge = chargesRef.current
      .filter(charge => charge.status === 'pendente' && charge.clienteId === contractId)
      .sort(
        (a, b) =>
          new Date(a.dataVencimento).getTime() - new Date(b.dataVencimento).getTime()
      )[0];

    if (pendingCharge) {
      return pendingCharge;
    }

    const newPendingCharge = buildPendingChargeForContract(contract, contact);
    if (!newPendingCharge) {
      throw new Error('Não foi possível gerar cobrança para este contrato.');
    }

    const chargeSaved = await storageService.saveCharge(newPendingCharge);
    if (!chargeSaved) {
      throw new Error('Não foi possível criar a cobrança. Contrato não encontrado.');
    }

    const refreshedCharges = await storageService.getCharges();
    chargesRef.current = refreshedCharges;
    setCharges(refreshedCharges);

    const createdCharge = refreshedCharges.find(
      item =>
        item.clienteId === contractId &&
        item.status === 'pendente' &&
        chargeDueDateKey(item.dataVencimento) ===
          chargeDueDateKey(newPendingCharge.dataVencimento)
    );

    if (!createdCharge) {
      throw new Error('Cobrança criada mas não encontrada.');
    }

    return createdCharge;
  };

  const registerClientPayment = async (contractId: string) => {
    try {
      await registerClientPayments(contractId, 1);
    } catch (error) {
      throw new Error(mapSupabaseError(error));
    }
  };

  const registerClientPayments = async (contractId: string, count: number): Promise<number> => {
    try {
      const contract = contractsRef.current.find(item => item.id === contractId);
      if (!contract) {
        throw new Error('Contrato não encontrado.');
      }

      const maxPayable = countPayableInstallments(contract);
      const targetCount = Math.max(0, Math.min(Math.floor(count), maxPayable));
      if (targetCount <= 0) {
        throw new Error('Contrato já quitado.');
      }

      let registered = 0;
      for (let i = 0; i < targetCount; i++) {
        const latestContract = contractsRef.current.find(item => item.id === contractId);
        if (!latestContract || !canRegisterPayment(latestContract)) {
          break;
        }

        const pendingCharge = await ensurePendingChargeForContract(contractId);
        await markChargeAsPaid(pendingCharge.id);
        registered += 1;
      }

      if (registered === 0) {
        throw new Error('Não foi possível registrar o pagamento.');
      }

      return registered;
    } catch (error) {
      throw new Error(mapSupabaseError(error));
    }
  };

  const undoPayment = async (paymentId: string) => {
    try {
      const payment = paymentsRef.current.find(item => item.id === paymentId);
      if (!payment) {
        throw new Error('Pagamento não encontrado.');
      }

      const contractPayments = paymentsRef.current
        .filter(item => item.clienteId === payment.clienteId)
        .sort(
          (a, b) =>
            new Date(b.dataPagamento).getTime() - new Date(a.dataPagamento).getTime()
        );

      if (contractPayments[0]?.id !== payment.id) {
        throw new Error(
          'Só é possível desfazer o pagamento mais recente deste cliente.'
        );
      }

      const charge =
        chargesRef.current.find(item => item.id === payment.chargeId) ??
        chargesRef.current.find(
          item =>
            item.clienteId === payment.clienteId &&
            item.status === 'pago' &&
            item.dataPagamento === payment.dataPagamento
        );

      await storageService.deletePayment(payment.id);

      const nextPayments = paymentsRef.current.filter(item => item.id !== payment.id);
      paymentsRef.current = nextPayments;
      setPayments(nextPayments);

      if (charge) {
        const revertedCharge: Charge = {
          ...charge,
          status: 'pendente',
          dataPagamento: undefined,
        };
        await storageService.saveCharge(revertedCharge);
      }

      const contract = contractsRef.current.find(item => item.id === payment.clienteId);
      if (contract) {
        const updatedContract = revertPaymentFromContract(contract, nextPayments, {
          revertedChargeDueDate: charge?.dataVencimento,
        });
        await storageService.saveContract(updatedContract);
        setContracts(prev =>
          prev.map(item => (item.id === contract.id ? updatedContract : item))
        );
        contractsRef.current = contractsRef.current.map(item =>
          item.id === contract.id ? updatedContract : item
        );

        // Remove cobranças pendentes futuras antes de recriar a correta
        const existingCharges = await storageService.getCharges();
        const pendingOthers = existingCharges.filter(
          item =>
            item.clienteId === contract.id &&
            item.status === 'pendente' &&
            (!charge || item.id !== charge.id)
        );
        for (const pending of pendingOthers) {
          await storageService.deleteCharge(pending.id);
        }

        if (charge) {
          const revertedCharge: Charge = {
            ...charge,
            status: 'pendente',
            dataPagamento: undefined,
          };
          await storageService.saveCharge(revertedCharge);
        }

        if (isContractActive(updatedContract)) {
          await syncPendingChargeForContract(updatedContract);
        }

        const refreshedCharges = await storageService.getCharges();
        chargesRef.current = refreshedCharges;
        setCharges(refreshedCharges);
      } else if (charge) {
        const refreshedCharges = await storageService.getCharges();
        chargesRef.current = refreshedCharges;
        setCharges(refreshedCharges);
      }
    } catch (error) {
      throw new Error(mapSupabaseError(error));
    }
  };

  const value: AppContextType = {
    customers,
    contracts: syncedContracts,
    clients,
    charges,
    loans: [],
    payments,
    metrics,
    dashboardData,
    isLoading,
    isRefreshing,
    loadError,
    setCharges,
    setPayments,
    addClient,
    updateClient,
    deleteClient,
    renewContract,
    markChargeAsPaid,
    registerClientPayment,
    registerClientPayments,
    undoPayment,
    refreshSystemData,
    refreshData,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (context === undefined) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
