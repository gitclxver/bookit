export type BookingStatus = 
| "CONFIRMED"
| "PENDING"
| "CANCELLED"
| "COMPLETED";

export interface Booking {
    id: string;
    customerName: string;
    serviceName: string;
    date: string;
    time: string;
    duration: number;
    price: number;
    status: BookingStatus;
}

export interface DashboardStat {
    title: string;
    value: string;
    change: string;
    description: string;
    trend: "up" | "down" | "neutral";
}


export type PricingType = "HOURLY" | "FIXED";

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
