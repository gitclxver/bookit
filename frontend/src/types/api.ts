export type Theme = "light" | "dark";

export interface TokenResponse {
  access_token: string;
  token_type: string;
}

export interface CustomerRegisterInput {
  first_name: string;
  last_name: string;
  email: string;
  password: string;
  phone?: string | null;
}

export interface CustomerLoginInput {
  email: string;
  password: string;
}

export interface CustomerProfileHint {
  email: string;
  first_name?: string;
  last_name?: string;
  phone?: string | null;
  email_verified?: boolean;
  awaiting_verification?: boolean;
  theme?: Theme | null;
}

export interface CustomerUpdated extends CustomerProfileHint {
  access_token: string | null;
}

export interface CustomerUpdate {
  first_name?: string;
  last_name?: string;
  phone?: string | null;
  email?: string;
  new_password?: string;
  current_password?: string;
  theme?: Theme;
}

export type DepositType = "PERCENT" | "FIXED";

export interface PublicBookingRules {
  deposit_type: DepositType;
  deposit_percent: number;
  deposit_amount: string | null;
  min_notice_hours: number;
  max_advance_days: number;
  payment_window_minutes: number;
  cancellation_notice_hours: number;
}

export interface PublicProvider {
  business_name: string;
  username: string;
  description: string | null;
  location: string | null;
  maps_url?: string | null;
  currency: string;
  timezone: string;
  booking_rules?: PublicBookingRules;
}

export interface ProviderCard {
  business_name: string;
  username: string;
  description: string | null;
  location: string | null;
}

export interface Admin {
  id: number;
  name: string;
  email: string;
  is_super: boolean;
  is_active: boolean;
  created_at: string;
}

export interface AdminUser {
  id: number;
  name: string;
  username: string | null;
  email: string | null;
  phone: string | null;
  email_verified: boolean;
  is_active: boolean;
  created_at: string;
}

export interface AdminBooking {
  id: number;
  provider_name: string;
  customer_name: string;
  service_name: string;
  date: string;
  start_time: string;
  duration_minutes: number;
  currency: string;
  total_price: string;
  status: string;
  payment_status: string;
  created_at: string;
}

export interface Page<T> {
  items: T[];
  total: number;
}

export interface CustomerBookingCreateInput {
  service_id: number;
  appointment_date: string;
  start_time: string;
  duration_minutes?: number | null;
  notes?: string | null;
  people?: number;
  extra_dates?: string[];
}

export interface BookingTrack extends BookingExtras {
  sessions?: {
    reference: string;
    date: string;
    start_time: string;
    status: string;
  }[];
  reference: string;
  provider_name: string;
  provider_username?: string;
  service_name: string;
  date: string;
  start_time: string;
  duration_minutes: number;
  currency: string;
  total_price: string;
  deposit_required: string;
  status: string;
  payment_status: string;
  expires_at?: string | null;
  email_state?: "account" | "missing" | "pending" | "confirmed";
  email_hint?: string | null;
  pay_in_cash?: boolean;
  calendar_key?: string;
  access_token?: string | null;
}

export type PaymentMethodType =
  | "EFT"
  | "DIRECT_DEPOSIT"
  | "EWALLET"
  | "EASYWALLET"
  | "MOBILE_WALLET"
  | "CASH";

export interface PaymentMethodPublic {
  id: number;
  method_type: PaymentMethodType;
  display_name: string;
  bank_name: string | null;
  account_holder: string | null;
  account_number: string | null;
  phone_number: string | null;
  branch_code: string | null;
  instructions: string | null;
}

export interface PaymentSubmitInput {
  payment_method_id: number;
  amount: number;
  reference?: string | null;
  proof_url?: string | null;
}

export interface HealthStatus {
  status: string;
  database: string;
}

export interface ApiHomeStatus {
  name: string;
  status: string;
  version: string;
}

export interface ExpireBookingsResult {
  expired_count: number;
}

export interface Provider {
  id: number;
  business_name: string;
  username: string;
  email: string;
  phone: string | null;
  description: string | null;
  location: string | null;
  maps_url?: string | null;
  timezone: string;
  currency: string;
  email_verified?: boolean;
  awaiting_verification?: boolean;
  theme?: Theme | null;
  is_active: boolean;
}

export interface ProviderUpdate {
  business_name?: string;
  username?: string;
  email?: string;
  current_password?: string;
  phone?: string | null;
  description?: string | null;
  location?: string | null;
  maps_url?: string | null;
  timezone?: string;
  currency?: string;
  theme?: Theme;
}

export interface BookingRules {
  id: number;
  provider_id: number;
  deposit_type: DepositType;
  deposit_percent: number;
  deposit_amount: string | null;
  min_notice_hours: number;
  max_advance_days: number;
  payment_window_minutes: number;
  cancellation_notice_hours: number;
}

export interface BookingRulesInput {
  deposit_type: DepositType;
  deposit_percent: number;
  deposit_amount: string | number | null;
  min_notice_hours: number;
  max_advance_days: number;
  payment_window_minutes: number;
  cancellation_notice_hours: number;
}

export interface BookingRuleOverride {
  id: number;
  deposit_type: DepositType;
  deposit_percent: number;
  deposit_amount: string | null;
  min_notice_hours: number;
  max_advance_days: number;
  payment_window_minutes: number;
  cancellation_notice_hours: number;
}

export interface BookingRuleOverrideInput {
  deposit_type?: DepositType;
  deposit_percent?: number;
  deposit_amount?: string | number | null;
  min_notice_hours?: number;
  max_advance_days?: number;
  payment_window_minutes?: number;
  cancellation_notice_hours?: number;
}

export interface DiscountInput {
  name: string;
  kind: "GROUP" | "SESSIONS";
  service_id: number | null;
  min_quantity: number;
  max_quantity: number;
  percent: number;
  is_active: boolean;
}

export interface Discount extends DiscountInput {
  id: number;
}

export interface BookingExtras {
  people?: number;
  discount_name?: string | null;
  discount_amount?: string;
  session_number?: number;
  session_count?: number;
  series_reference?: string | null;
}

export interface Service {
  id: number;
  provider_id: number;
  name: string;
  description: string | null;
  pricing_type: "FIXED" | "HOURLY";
  price: string;
  duration_minutes: number;
  duration_step_minutes: number;
  flexible_duration: boolean;
  max_duration_minutes: number | null;
  is_active: boolean;
  rule_override: BookingRuleOverride | null;
  resolved_deposit?: string | null;
  discounts?: Discount[];
}

export interface ServiceInput {
  name: string;
  description?: string | null;
  pricing_type: "FIXED" | "HOURLY";
  price: number;
  duration_minutes: number;
  duration_step_minutes?: number;
  flexible_duration?: boolean;
  max_duration_minutes?: number | null;
  is_active?: boolean;
  rule_override?: BookingRuleOverrideInput | null;
  clear_rule_override?: boolean;
}

export interface AvailabilityWindow {
  id: number;
  weekday: number;
  start_time: string;
  end_time: string;
}

export interface AvailabilityWindowInput {
  weekday: number;
  start_time: string;
  end_time: string;
}

export interface AvailabilityExceptionInput {
  exception_date: string;
  is_closed: boolean;
  start_time?: string | null;
  end_time?: string | null;
  note?: string | null;
}

export interface PublicException {
  date: string;
  is_closed: boolean;
  start_time: string | null;
  end_time: string | null;
  note: string | null;
}

export interface PublicBusySlot {
  date: string;
  start_time: string;
  duration_minutes: number;
}

export interface PublicAvailability {
  weekly: { weekday: number; start_time: string; end_time: string }[];
  exceptions: PublicException[];
  busy?: PublicBusySlot[];
}

export interface PaymentMethod {
  id: number;
  method_type: PaymentMethodType;
  display_name: string;
  bank_name: string | null;
  account_holder: string | null;
  account_number: string | null;
  phone_number: string | null;
  branch_code: string | null;
  instructions: string | null;
  is_active: boolean;
}

export interface PaymentMethodInput {
  method_type: PaymentMethodType;
  display_name: string;
  bank_name?: string | null;
  account_holder?: string | null;
  account_number?: string | null;
  phone_number?: string | null;
  branch_code?: string | null;
  instructions?: string | null;
  is_active?: boolean;
}

export interface Booking extends BookingExtras {
  id: number;
  reference: string;
  provider_id: number;
  customer_id: number;
  service_id: number;
  service_name: string;
  date: string;
  start_time: string;
  duration_minutes: number;
  currency: string;
  total_price: string;
  deposit_required: string;
  status: string;
  payment_status: string;
  expires_at: string | null;
  notes: string | null;
  customer_name?: string;
  customer_phone?: string | null;
  amount_paid?: string;
  provider_name?: string;
  provider_username?: string;
  pay_in_cash?: boolean;
  calendar_key?: string;
  access_token?: string | null;
}

export interface BookingCreateInput {
  service_id: number;
  first_name: string;
  last_name: string;
  email?: string | null;
  phone?: string | null;
  appointment_date: string;
  start_time: string;
  duration_minutes?: number | null;
  notes?: string | null;
  people?: number;
  extra_dates?: string[];
}

export interface Payment {
  id: number;
  booking_id: number;
  payment_method_id: number | null;
  amount: string;
  currency: string;
  reference: string | null;
  proof_url: string | null;
  status: string;
  provider_note: string | null;
  refunded_amount: string;
  refund_note: string | null;
  submitted_at: string;
  verified_at: string | null;
}

export interface Notification {
  id: number;
  title: string;
  message: string;
  notification_type: string;
  is_read: boolean;
  created_at: string;
}

export interface AuditLog {
  id: number;
  action: string;
  entity_type: string;
  entity_id: string | null;
  details: string | null;
  created_at: string;
}
