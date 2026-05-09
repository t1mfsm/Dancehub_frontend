export type PaymentOrderServer = {
  id: number;
  order_number: string;
  token: string;
  amount: number;
  status: string;
  expires_at: string;
  paid_at?: string | null;
  receipt_email?: string;
  payment_method?: string;
  course_id: number;
  course_name: string;
};

export type PaymentOrderResponseServer = {
  payment_order: PaymentOrderServer;
  enrollment_status: string | null;
  paid: boolean;
};

export type PayByCardPayloadServer = {
  receipt_email: string;
  card_number: string;
  cardholder_name: string;
  expiry: string;
  cvv: string;
};

export type PayBySbpPayloadServer = {
  receipt_email: string;
};
