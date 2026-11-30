export type BookingStatus =
  | "PENDING"
  | "CONFIRMED"
  | "COMPLETED"
  | "CANCELLED"
  | "REJECTED";

export type PaymentStatus =
  | "UNPAID"
  | "DEPOSIT_PAID"
  | "PARTIALLY_PAID"
  | "PAID"
  | "REFUNDED";

export type PricingType = "HOURLY" | "FIXED";

export interface Provider {
  id: string;
  name: string;
  username: string;
  description: string;
  email: string;
  phone: string;
  location: string;
  isActive: boolean;
}

export interface Customer {
  id: string;
  name: string;
  email: string;
  phone: string;
}

export interface Service {
  id: string;
  providerId: string;
  name: string;
  description: string;
  pricingType: PricingType;
  price: number;
  duration: number;
  isActive: boolean;
}

export interface Booking {
  id: string;
  providerId: string;
  customerId: string;
  serviceId: string;

  customerName: string;
  serviceName: string;

  date: string;
  startTime: string;
  endTime: string;

  duration: number;
  price: number;

  bookingStatus: BookingStatus;
  paymentStatus: PaymentStatus;
}

export interface DashboardStat {
  title: string;
  value: string;
  change: string;
  description: string;
  trend: "up" | "down" | "neutral";
}
