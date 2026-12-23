import type {
  Discount,
  DiscountInput,
  Admin,
  AdminBooking,
  AdminUser,
  ApiHomeStatus,
  AuditLog,
  AvailabilityExceptionInput,
  AvailabilityWindow,
  AvailabilityWindowInput,
  Booking,
  BookingCreateInput,
  BookingRules,
  BookingRulesInput,
  BookingRuleOverrideInput,
  BookingTrack,
  CustomerBookingCreateInput,
  CustomerLoginInput,
  CustomerProfileHint,
  CustomerUpdate,
  CustomerUpdated,
  CustomerRegisterInput,
  ExpireBookingsResult,
  HealthStatus,
  Notification,
  Page,
  Payment,
  PaymentMethod,
  PaymentMethodInput,
  PaymentMethodPublic,
  PaymentSubmitInput,
  Provider,
  ProviderCard,
  ProviderUpdate,
  PublicAvailability,
  PublicProvider,
  Service,
  ServiceInput,
  TokenResponse,
} from "@/types/api";
import {
  getBookingAccess,
  getCustomerToken,
  getProviderToken,
  saveBookingAccess,
} from "@/lib/customer-session";
import { markBackendReady, markBackendWaking } from "@/lib/server-warmup";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "/api/v1";
const ROOT_BASE =
  API_BASE === "/api/v1" ? "" : API_BASE.replace(/\/api\/v1\/?$/, "");

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function messageFromBody(body: unknown, fallback: string) {
  if (!body || typeof body !== "object" || !("detail" in body)) {
    return fallback;
  }

  const detail = (body as { detail: unknown }).detail;

  if (typeof detail === "string") {
    return detail;
  }

  if (Array.isArray(detail)) {
    const parts = detail.map((item) => {
      if (item && typeof item === "object" && "msg" in item) {
        return String((item as { msg: unknown }).msg).replace(
          /^Value error, /,
          "",
        );
      }
      return String(item);
    });
    return parts.join(" ");
  }

  return fallback;
}

const cleanReference = (reference: string) => reference.trim().toUpperCase();

function bookingAuth(reference: string) {
  const access = getBookingAccess(cleanReference(reference));
  return {
    token: getCustomerToken() ?? getProviderToken(),
    headers: access ? { "X-Booking-Access": access } : undefined,
  };
}

function bookingPath(reference: string) {
  return `/public/bookings/${encodeURIComponent(cleanReference(reference))}`;
}

function rememberAccess<
  T extends {
    reference: string;
    series_reference?: string | null;
    access_token?: string | null;
  },
>(booking: T) {
  saveBookingAccess(booking);
  return booking;
}

const RETRY_DELAYS_MS = [1500, 3000, 5000];
const COLD_START_STATUSES = new Set([502, 503, 504]);

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function request<T>(
  path: string,
  options: {
    method?: string;
    token?: string | null;
    body?: unknown;
    headers?: HeadersInit;
    base?: string;
    retry?: boolean;
  } = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  const method = (options.method ?? "GET").toUpperCase();

  if (options.body !== undefined) {
    headers.set("Content-Type", "application/json");
  }

  if (options.token) {
    headers.set("Authorization", `Bearer ${options.token}`);
  }

  const canRetry =
    options.retry ?? (method === "GET" || headers.has("Idempotency-Key"));
  const base = options.base ?? API_BASE;
  const maxAttempts = canRetry ? RETRY_DELAYS_MS.length + 1 : 1;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const response = await fetch(`${base}${path}`, {
        method,
        headers,
        body:
          options.body !== undefined ? JSON.stringify(options.body) : undefined,
        cache: "no-store",
      });

      if (
        COLD_START_STATUSES.has(response.status) &&
        attempt < maxAttempts - 1
      ) {
        markBackendWaking();
        await delay(RETRY_DELAYS_MS[attempt]);
        continue;
      }

      markBackendReady();

      if (response.status === 204) {
        return undefined as T;
      }

      const text = await response.text();
      let payload: unknown = null;
      if (text) {
        try {
          payload = JSON.parse(text) as unknown;
        } catch {
          payload = null;
        }
      }

      if (!response.ok) {
        throw new ApiError(
          response.status,
          messageFromBody(payload, `Request failed (${response.status}).`),
        );
      }

      return payload as T;
    } catch (caught) {
      if (caught instanceof ApiError) {
        throw caught;
      }
      if (attempt < maxAttempts - 1) {
        markBackendWaking();
        await delay(RETRY_DELAYS_MS[attempt]);
        continue;
      }
      throw caught;
    }
  }

  throw new ApiError(503, "Service temporarily unavailable while waking up.");
}

export const api = {
  home() {
    return request<ApiHomeStatus>(API_BASE === "/api/v1" ? "/api/info" : "/", {
      base: ROOT_BASE,
    });
  },

  health() {
    return request<HealthStatus>(
      API_BASE === "/api/v1" ? "/api/health" : "/health",
      { base: ROOT_BASE },
    );
  },

  register(body: {
    business_name: string;
    username: string;
    email: string;
    password: string;
    phone?: string;
    description?: string;
    location?: string;
    timezone?: string;
    currency?: string;
  }) {
    return request<TokenResponse>("/auth/register", { method: "POST", body });
  },

  login(body: { email: string; password: string }) {
    return request<TokenResponse>("/auth/login", { method: "POST", body });
  },

  registerCustomer(body: CustomerRegisterInput) {
    return request<TokenResponse>("/auth/customers/register", {
      method: "POST",
      body,
    });
  },

  loginCustomer(body: CustomerLoginInput) {
    return request<TokenResponse>("/auth/customers/login", {
      method: "POST",
      body,
    });
  },

  requestVerification(email: string, role: "provider" | "customer") {
    return request<{ message: string }>("/auth/request-verification", {
      method: "POST",
      body: { email, role },
    });
  },

  verifyEmail(token: string) {
    return request<{ verified: boolean; role: string; email: string }>(
      "/auth/verify-email",
      {
        method: "POST",
        body: { token },
      },
    );
  },

  forgotPassword(email: string, role: "provider" | "customer") {
    return request<{ message: string }>("/auth/forgot-password", {
      method: "POST",
      body: { email, role },
    });
  },

  resetPassword(token: string, newPassword: string) {
    return request<{ reset: boolean; role: string }>("/auth/reset-password", {
      method: "POST",
      body: { token, new_password: newPassword },
    });
  },

  me(token: string) {
    return request<Provider>("/providers/me", { token });
  },

  updateMe(token: string, body: ProviderUpdate) {
    return request<Provider>("/providers/me", { method: "PATCH", token, body });
  },

  publicProvider(username: string) {
    return request<PublicProvider>(
      `/public/providers/${encodeURIComponent(username.trim().toLowerCase())}`,
    );
  },

  async allProviders() {
    const items: ProviderCard[] = [];
    let total = 0;
    do {
      const page = await request<Page<ProviderCard>>(
        `/public/providers?limit=100&offset=${items.length}`,
      );
      if (page.items.length === 0) break;
      items.push(...page.items);
      total = page.total;
    } while (items.length < total);
    return items;
  },

  discounts(token: string) {
    return request<Discount[]>("/discounts", { token });
  },

  saveDiscount(token: string, id: number | null, body: DiscountInput) {
    return request<Discount>(id ? `/discounts/${id}` : "/discounts", {
      method: id ? "PUT" : "POST",
      token,
      body,
    });
  },

  deleteDiscount(token: string, id: number) {
    return request<void>(`/discounts/${id}`, { method: "DELETE", token });
  },

  services(token: string) {
    return request<Service[]>("/services", { token });
  },

  createService(token: string, body: ServiceInput) {
    return request<Service>("/services", { method: "POST", token, body });
  },

  updateService(
    token: string,
    id: number,
    body: Partial<ServiceInput> & {
      rule_override?: BookingRuleOverrideInput | null;
      clear_rule_override?: boolean;
    },
  ) {
    return request<Service>(`/services/${id}`, {
      method: "PATCH",
      token,
      body,
    });
  },

  clearServiceRuleOverride(token: string, id: number) {
    return request<void>(`/services/${id}/rule-override`, {
      method: "DELETE",
      token,
    });
  },

  publicServices(username: string) {
    return request<Service[]>(
      `/public/providers/${encodeURIComponent(username.trim().toLowerCase())}/services`,
    );
  },

  availability(token: string) {
    return request<AvailabilityWindow[]>("/availability", { token });
  },

  replaceAvailability(token: string, body: AvailabilityWindowInput[]) {
    return request<AvailabilityWindow[]>("/availability", {
      method: "PUT",
      token,
      body,
    });
  },

  addException(token: string, body: AvailabilityExceptionInput) {
    return request<unknown>("/availability/exceptions", {
      method: "POST",
      token,
      body,
    });
  },

  removeException(token: string, date: string) {
    return request<void>(`/availability/exceptions/${date}`, {
      method: "DELETE",
      token,
    });
  },

  publicAvailability(username: string, fromDate: string, days = 60) {
    const params = new URLSearchParams({
      from_date: fromDate,
      days: String(days),
    });
    return request<PublicAvailability>(
      `/public/providers/${encodeURIComponent(username.trim().toLowerCase())}/availability?${params.toString()}`,
    );
  },

  bookingRules(token: string) {
    return request<BookingRules>("/booking-rules", { token });
  },

  updateBookingRules(token: string, body: BookingRulesInput) {
    return request<BookingRules>("/booking-rules", {
      method: "PUT",
      token,
      body,
    });
  },

  paymentMethods(token: string) {
    return request<PaymentMethod[]>("/payment-methods", { token });
  },

  createPaymentMethod(token: string, body: PaymentMethodInput) {
    return request<PaymentMethod>("/payment-methods", {
      method: "POST",
      token,
      body,
    });
  },

  updatePaymentMethod(
    token: string,
    id: number,
    body: Partial<PaymentMethodInput>,
  ) {
    return request<PaymentMethod>(`/payment-methods/${id}`, {
      method: "PATCH",
      token,
      body,
    });
  },

  deletePaymentMethod(token: string, id: number) {
    return request<void>(`/payment-methods/${id}`, {
      method: "DELETE",
      token,
    });
  },

  setPaymentMethodActive(token: string, id: number, active: boolean) {
    return request<{ id: number; is_active: boolean }>(
      `/payment-methods/${id}/active?active=${active}`,
      { method: "PATCH", token },
    );
  },

  publicPaymentMethods(username: string) {
    return request<PaymentMethodPublic[]>(
      `/public/providers/${encodeURIComponent(username.trim().toLowerCase())}/payment-methods`,
    );
  },

  bookings(token: string) {
    return request<Booking[]>("/bookings", { token });
  },

  createBooking(
    username: string,
    body: BookingCreateInput,
    idempotencyKey: string,
    providerToken?: string,
  ) {
    return request<Booking>(
      `/public/providers/${encodeURIComponent(username.trim().toLowerCase())}/bookings`,
      {
        method: "POST",
        token: providerToken,
        body,
        headers: { "Idempotency-Key": idempotencyKey },
      },
    ).then(rememberAccess);
  },

  customerCreateBooking(
    token: string,
    username: string,
    body: CustomerBookingCreateInput,
    idempotencyKey: string,
  ) {
    return request<Booking>(
      `/customer/providers/${encodeURIComponent(username.trim().toLowerCase())}/bookings`,
      {
        method: "POST",
        token,
        body,
        headers: { "Idempotency-Key": idempotencyKey },
      },
    );
  },

  updateBookingStatus(token: string, id: number, status: string) {
    return request<Booking>(`/bookings/${id}/status`, {
      method: "PATCH",
      token,
      body: { status },
    });
  },

  trackBooking(reference: string) {
    return request<BookingTrack>(
      bookingPath(reference),
      bookingAuth(reference),
    );
  },

  openBooking(reference: string, contact: string) {
    return request<BookingTrack>(`${bookingPath(reference)}/access`, {
      ...bookingAuth(reference),
      method: "POST",
      body: { contact },
    }).then(rememberAccess);
  },

  chooseCash(reference: string) {
    return request<{ reference: string; status: string; pay_in_cash: boolean }>(
      `${bookingPath(reference)}/cash`,
      { ...bookingAuth(reference), method: "POST" },
    );
  },

  setBookingEmail(reference: string, email?: string) {
    return request<BookingTrack>(`${bookingPath(reference)}/email`, {
      ...bookingAuth(reference),
      method: "POST",
      body: { email: email ?? null },
    });
  },

  verifyBookingEmail(token: string) {
    return request<BookingTrack>("/public/booking-email/verify", {
      method: "POST",
      body: { token },
    }).then(rememberAccess);
  },

  customerMe(token: string) {
    return request<CustomerProfileHint>("/customers/me", { token });
  },

  updateCustomer(token: string, changes: CustomerUpdate) {
    return request<CustomerUpdated>("/customers/me", {
      method: "PATCH",
      token,
      body: changes,
    });
  },

  customerBookings(token: string) {
    return request<Booking[]>("/customers/me/bookings", { token });
  },

  cancelBooking(token: string, id: number, reason: string) {
    return request<{ reference: string; status: string }>(
      `/bookings/${id}/cancel`,
      { method: "POST", token, body: { reason: reason || null } },
    );
  },

  rescheduleBooking(
    token: string,
    id: number,
    appointmentDate: string,
    startTime: string,
  ) {
    return request<{ reference: string; date: string; start_time: string }>(
      `/bookings/${id}/reschedule`,
      {
        method: "POST",
        token,
        body: { appointment_date: appointmentDate, start_time: startTime },
      },
    );
  },

  customerCancelBooking(token: string, id: number, reason: string) {
    return request<{ reference: string; status: string }>(
      `/customer/bookings/${id}/cancel`,
      { method: "POST", token, body: { reason: reason || null } },
    );
  },

  customerRescheduleBooking(
    token: string,
    id: number,
    appointmentDate: string,
    startTime: string,
  ) {
    return request<{ reference: string; date: string; start_time: string }>(
      `/customer/bookings/${id}/reschedule`,
      {
        method: "POST",
        token,
        body: { appointment_date: appointmentDate, start_time: startTime },
      },
    );
  },

  payments(token: string) {
    return request<Payment[]>("/payments", { token });
  },

  submitPayment(reference: string, body: PaymentSubmitInput) {
    return request<Payment>(`${bookingPath(reference)}/payments`, {
      ...bookingAuth(reference),
      method: "POST",
      body,
    });
  },

  recordCash(token: string, bookingId: number, amount: number, note: string) {
    return request<Payment>(`/bookings/${bookingId}/cash`, {
      method: "POST",
      token,
      body: { amount, note: note || null },
    });
  },

  verifyPayment(
    token: string,
    id: number,
    approved: boolean,
    providerNote: string,
  ) {
    return request<Payment>(`/payments/${id}/verify`, {
      method: "POST",
      token,
      body: { approved, provider_note: providerNote || null },
    });
  },

  refundPayment(token: string, id: number, amount: number, note: string) {
    return request<{
      payment_id: number;
      refunded_amount: string;
      payment_status: string;
    }>(`/payments/${id}/refund`, {
      method: "POST",
      token,
      body: { amount, note: note || null },
    });
  },

  notifications(token: string) {
    return request<Notification[]>("/notifications/provider", { token });
  },

  markNotificationRead(token: string, id: number) {
    return request<{ id: number; is_read: boolean }>(
      `/notifications/${id}/read`,
      { method: "PATCH", token },
    );
  },

  customerNotifications(token: string) {
    return request<Notification[]>("/notifications/customer", { token });
  },

  markCustomerNotificationRead(token: string, id: number) {
    return request<{ id: number; is_read: boolean }>(
      `/notifications/customer/${id}/read`,
      { method: "PATCH", token },
    );
  },

  bookingCalendarUrl(booking: { reference: string; calendar_key?: string }) {
    return `${API_BASE}${bookingPath(booking.reference)}/calendar.ics?key=${encodeURIComponent(booking.calendar_key ?? "")}`;
  },

  auditLogs(token: string) {
    return request<AuditLog[]>("/audit-logs", { token });
  },

  adminLogin(body: { email: string; password: string }) {
    return request<TokenResponse>("/auth/admin/login", {
      method: "POST",
      body,
    });
  },

  adminMe(token: string) {
    return request<Admin>("/admin/me", { token });
  },

  adminUsers(
    token: string,
    role: "provider" | "customer",
    q: string,
    offset: number,
  ) {
    const params = new URLSearchParams({ role, q, offset: String(offset) });
    return request<Page<AdminUser>>(`/admin/users?${params.toString()}`, {
      token,
    });
  },

  adminBookings(token: string, q: string, offset: number) {
    const params = new URLSearchParams({ q, offset: String(offset) });
    return request<Page<AdminBooking>>(`/admin/bookings?${params.toString()}`, {
      token,
    });
  },

  adminSetPassword(
    token: string,
    role: "provider" | "customer" | "admin",
    id: number,
    password: string,
  ) {
    return request<{ updated: boolean }>(`/admin/users/${role}/${id}/password`, {
      method: "POST",
      token,
      body: { password },
    });
  },

  adminSendResetLink(token: string, role: "provider" | "customer", id: number) {
    return request<{ message: string }>(
      `/admin/users/${role}/${id}/reset-link`,
      { method: "POST", token },
    );
  },

  admins(token: string) {
    return request<Admin[]>("/admin/admins", { token });
  },

  createAdmin(
    token: string,
    body: { name: string; email: string; password: string; is_super: boolean },
  ) {
    return request<Admin>("/admin/admins", { method: "POST", token, body });
  },

  expirePendingBookings(jobSecret: string) {
    return request<ExpireBookingsResult>("/internal/jobs/expire-bookings", {
      method: "POST",
      headers: { "X-Job-Secret": jobSecret },
    });
  },
};
