import { authFetch } from '@/src/lib/firebase';
import type {
  AttendanceRecord,
  BookingStatus,
  BookingType,
  ClassBooking,
  ClassSession,
  Enquiry,
  Expense,
  ExpenseCategory,
  GymBootstrapPayload,
  GymClass,
  GymSettings,
  LeadSource,
  LeadStage,
  Member,
  MembershipPlan,
  Payment,
  PaymentMode,
  SessionStatus,
  Subscription,
} from '@/src/types';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await authFetch(url, init);
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) {
    const message =
      data && typeof data === 'object' && 'error' in data && typeof data.error === 'string'
        ? data.error
        : `Request failed (${res.status})`;
    throw new Error(message);
  }
  return data as T;
}

export const gymApi = {
  bootstrap: () => requestJson<GymBootstrapPayload>('/api/bootstrap'),

  resetDemo: () =>
    requestJson<GymBootstrapPayload>('/api/reset-demo', {
      method: 'POST',
    }),

  updateSettings: (patch: Partial<GymSettings>) =>
    requestJson<{ settings: GymSettings }>('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  addMember: (input: {
    name: string;
    phone: string;
    email?: string;
    gender: 'M' | 'F' | 'Other';
    planId: string;
    trainerId: string;
    joinDate: string;
    emergencyContact: string;
    notes?: string;
    ptAddon?: boolean;
    collectInitialFee?: boolean;
    paymentMode?: PaymentMode;
  }) =>
    requestJson<{ member: Member; subscription: Subscription; payment: Payment | null }>(
      '/api/members',
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    ),

  updateMember: (id: string, patch: Partial<Member>) =>
    requestJson<{ member: Member }>(`/api/members/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  toggleFreezeMember: (id: string) =>
    requestJson<{ member: Member; subscription: Subscription | null }>(
      `/api/members/${encodeURIComponent(id)}/toggle-freeze`,
      { method: 'POST' }
    ),

  addBodyStat: (
    memberId: string,
    stat: { date: string; weightKg: number; bodyFatPct?: number; waistIn?: number }
  ) =>
    requestJson<{ stat: { id: string; date: string; weightKg: number; bodyFatPct?: number; waistIn?: number } }>(
      `/api/members/${encodeURIComponent(memberId)}/body-stats`,
      {
        method: 'POST',
        body: JSON.stringify(stat),
      }
    ),

  collectFee: (input: {
    memberId: string;
    planId: string;
    discount: number;
    admissionFee: number;
    ptAddonFee: number;
    mode: PaymentMode;
    date: string;
    note?: string;
  }) =>
    requestJson<{ payment: Payment; subscription: Subscription; member: Member }>(
      '/api/payments/collect',
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    ),

  addExpense: (input: {
    title: string;
    category: ExpenseCategory;
    amount: number;
    date: string;
    mode: PaymentMode;
    note: string;
    recurring: boolean;
  }) =>
    requestJson<{ expense: Expense }>('/api/expenses', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  deleteExpense: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/expenses/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  checkInMember: (memberId: string, date?: string) =>
    requestJson<{ created: boolean; record: AttendanceRecord }>('/api/attendance/check-in', {
      method: 'POST',
      body: JSON.stringify({ memberId, date }),
    }),

  addPlan: (input: Omit<MembershipPlan, 'id'>) =>
    requestJson<{ plan: MembershipPlan }>('/api/plans', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  updatePlan: (id: string, patch: Partial<MembershipPlan>) =>
    requestJson<{ plan: MembershipPlan }>(`/api/plans/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  deletePlan: (id: string) =>
    requestJson<{ archived: boolean }>(`/api/plans/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  addEnquiry: (input: {
    name: string;
    phone: string;
    source: LeadSource;
    interestedPlanId: string;
    stage: LeadStage;
    notes: string;
    followUpDate: string;
  }) =>
    requestJson<{ enquiry: Enquiry }>('/api/enquiries', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  updateEnquiryStage: (id: string, stage: LeadStage) =>
    requestJson<{ enquiry: Enquiry }>(`/api/enquiries/${encodeURIComponent(id)}/stage`, {
      method: 'PATCH',
      body: JSON.stringify({ stage }),
    }),

  convertEnquiry: (id: string, trainerId: string, mode: PaymentMode) =>
    requestJson<{
      member: Member;
      subscription: Subscription;
      payment: Payment;
      enquiry: Enquiry;
    }>(`/api/enquiries/${encodeURIComponent(id)}/convert`, {
      method: 'POST',
      body: JSON.stringify({ trainerId, mode }),
    }),

  addClass: (input: Omit<GymClass, 'id' | 'active'>) =>
    requestJson<{ gymClass: GymClass }>('/api/classes', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  updateClass: (id: string, patch: Partial<GymClass>) =>
    requestJson<{ gymClass: GymClass }>(`/api/classes/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  addClassSession: (input: Omit<ClassSession, 'id' | 'status'>) =>
    requestJson<{ session: ClassSession }>('/api/class-sessions', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  updateClassSessionStatus: (id: string, status: SessionStatus) =>
    requestJson<{ session: ClassSession }>(
      `/api/class-sessions/${encodeURIComponent(id)}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }
    ),

  bookClass: (input: {
    sessionId: string;
    bookingType: BookingType;
    memberId?: string;
    enquiryId?: string;
    guestName?: string;
    guestPhone?: string;
    notes?: string;
  }) =>
    requestJson<{
      booking: ClassBooking;
      updatedEnquiry: Enquiry | null;
      waitlisted: boolean;
    }>('/api/class-bookings', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  updateBookingStatus: (id: string, status: BookingStatus) =>
    requestJson<{
      booking: ClassBooking;
      promoted: ClassBooking | null;
      attendanceCreated: AttendanceRecord | null;
    }>(`/api/class-bookings/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
};
