export interface PaymentHistoryEntry {
  id: string;
  valor: number;
  data: string;
  hora: string;
  parcelaNumero: number;
}

export interface Payment {
  id: string;
  chargeId: string;
  clienteId: string;
  clienteNome: string;
  valor: number;
  dataPagamento: string;
  formaPagamento?: string;
}
