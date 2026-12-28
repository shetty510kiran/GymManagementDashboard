import { create } from 'zustand';
import type {
  AttendanceRecord,
  AuthUser,
  BodyStatLog,
  BookingStatus,
  BookingType,
  ClassBooking,
  ClassSession,
  Enquiry,
  Expense,
  GymClass,
  GymSettings,
  LeadStage,
  Member,
  MembershipPlan,
  Payment,
  PaymentMode,
  SessionStatus,
  Subscription,
  Trainer,
} from '@/src/types';
import { gymApi } from '@/src/lib/api';

interface CollectFeeInput {
  memberId: string;
  planId: string;
  discount: number;
  admissionFee: number;
  ptAddonFee: number;
  mode: PaymentMode;
  date: string;
  note?: string;
}

interface AddMemberInput {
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
}

interface BookClassInput {
  sessionId: string;
  bookingType: BookingType;
  memberId?: string;
  enquiryId?: string;
  guestName?: string;
  guestPhone?: string;
  notes?: string;
}

const DEFAULT_SETTINGS: GymSettings = {
  gymName: 'Body language Gym',
  tagline: 'Fitness & More · Strength · Conditioning',
  address:
    'Sanghvi Garden, A-1, Manpada Road, Near Union Bank, Sagaon, Sudama Nagar, Dombivli East, Thane, Maharashtra 421203',
  phone: '9845011223',
  gstin: '',
  ownerName: 'Owner',
  reminderDays: 7,
  whatsappTemplate:
    'Hi {name}, your gym fee of ₹{amount} is due on {date}. Please renew at the desk or via UPI. – {gymName}',
  darkMode: false,
};

interface GymState {
  // Auth & Sync
  isAuthReady: boolean;
  isAuthenticated: boolean;
  isHydrating: boolean;
  isHydrated: boolean;
  loadError: string | null;
  user: AuthUser | null;

  // Domain Data (synced from Cloud SQL PostgreSQL)
  settings: GymSettings;
  trainers: Trainer[];
  plans: MembershipPlan[];
  members: Member[];
  subscriptions: Subscription[];
  payments: Payment[];
  expenses: Expense[];
  attendance: AttendanceRecord[];
  enquiries: Enquiry[];
  classes: GymClass[];
  classSessions: ClassSession[];
  classBookings: ClassBooking[];

  // Lifecycle
  setAuthReady: (ready: boolean) => void;
  clearSession: () => void;
  hydrateFromServer: () => Promise<void>;

  // Members
  addMember: (input: AddMemberInput) => Promise<Member>;
  updateMember: (id: string, patch: Partial<Member>) => Promise<void>;
  toggleFreezeMember: (id: string) => Promise<void>;
  addBodyStat: (memberId: string, stat: Omit<BodyStatLog, 'id'>) => Promise<void>;

  // Fees / Payments
  collectFee: (input: CollectFeeInput) => Promise<Payment>;

  // Expenses
  addExpense: (expense: Omit<Expense, 'id'>) => Promise<Expense>;
  deleteExpense: (id: string) => Promise<void>;

  // Attendance
  checkInMember: (memberId: string, date?: string) => Promise<{ created: boolean; record: AttendanceRecord }>;

  // Plans
  addPlan: (plan: Omit<MembershipPlan, 'id'>) => Promise<MembershipPlan>;
  updatePlan: (id: string, patch: Partial<MembershipPlan>) => Promise<void>;
  deletePlan: (id: string) => Promise<{ archived: boolean }>;

  // Enquiries
  addEnquiry: (enquiry: Omit<Enquiry, 'id' | 'createdAt' | 'convertedMemberId'>) => Promise<Enquiry>;
  updateEnquiryStage: (id: string, stage: LeadStage) => Promise<void>;
  convertEnquiryToMember: (id: string, trainerId: string, mode: PaymentMode) => Promise<Member | null>;

  // Classes & Trial Bookings
  addClass: (input: Omit<GymClass, 'id' | 'active'>) => Promise<GymClass>;
  updateClass: (id: string, patch: Partial<GymClass>) => Promise<void>;
  addClassSession: (input: Omit<ClassSession, 'id' | 'status'>) => Promise<ClassSession>;
  updateClassSessionStatus: (id: string, status: SessionStatus) => Promise<void>;
  bookClass: (input: BookClassInput) => Promise<{ booking: ClassBooking; waitlisted: boolean }>;
  updateBookingStatus: (
    id: string,
    status: BookingStatus
  ) => Promise<{ promoted: ClassBooking | null; attendanceCreated: AttendanceRecord | null }>;

  // Settings
  updateSettings: (patch: Partial<GymSettings>) => Promise<void>;
  toggleDarkMode: () => Promise<void>;
  resetDemoData: () => Promise<void>;
}

export const useGymStore = create<GymState>()((set, get) => ({
  isAuthReady: false,
  isAuthenticated: false,
  isHydrating: false,
  isHydrated: false,
  loadError: null,
  user: null,

  settings: DEFAULT_SETTINGS,
  trainers: [],
  plans: [],
  members: [],
  subscriptions: [],
  payments: [],
  expenses: [],
  attendance: [],
  enquiries: [],
  classes: [],
  classSessions: [],
  classBookings: [],

  setAuthReady: (ready) => set({ isAuthReady: ready }),

  clearSession: () =>
    set({
      isAuthenticated: false,
      isHydrating: false,
      isHydrated: false,
      loadError: null,
      user: null,
      trainers: [],
      plans: [],
      members: [],
      subscriptions: [],
      payments: [],
      expenses: [],
      attendance: [],
      enquiries: [],
      classes: [],
      classSessions: [],
      classBookings: [],
    }),

  hydrateFromServer: async () => {
    set({ isHydrating: true, loadError: null, isAuthenticated: true });
    try {
      const data = await gymApi.bootstrap();
      set({
        user: data.user,
        settings: data.settings,
        trainers: data.trainers,
        plans: data.plans,
        members: data.members,
        subscriptions: data.subscriptions,
        payments: data.payments,
        expenses: data.expenses,
        attendance: data.attendance,
        enquiries: data.enquiries,
        classes: data.classes,
        classSessions: data.classSessions,
        classBookings: data.classBookings,
        isHydrating: false,
        isHydrated: true,
        loadError: null,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not load gym workspace.';
      set({ isHydrating: false, loadError: message });
      throw error;
    }
  },

  addMember: async (input) => {
    const { member, subscription, payment } = await gymApi.addMember(input);
    set((state) => ({
      members: [member, ...state.members],
      subscriptions: [subscription, ...state.subscriptions],
      payments: payment ? [payment, ...state.payments] : state.payments,
    }));
    return member;
  },

  updateMember: async (id, patch) => {
    const { member } = await gymApi.updateMember(id, patch);
    set((state) => ({
      members: state.members.map((m) =>
        m.id === id ? { ...m, ...member, bodyStats: m.bodyStats } : m
      ),
    }));
  },

  toggleFreezeMember: async (id) => {
    const { member, subscription } = await gymApi.toggleFreezeMember(id);
    set((state) => ({
      members: state.members.map((m) =>
        m.id === id ? { ...m, status: member.status } : m
      ),
      subscriptions: subscription
        ? state.subscriptions.map((s) => (s.id === subscription.id ? subscription : s))
        : state.subscriptions,
    }));
  },

  addBodyStat: async (memberId, stat) => {
    const { stat: created } = await gymApi.addBodyStat(memberId, stat);
    set((state) => ({
      members: state.members.map((m) =>
        m.id === memberId
          ? {
              ...m,
              bodyStats: [...m.bodyStats, created].sort((a, b) => (a.date > b.date ? 1 : -1)),
            }
          : m
      ),
    }));
  },

  collectFee: async (input) => {
    const { payment, subscription, member } = await gymApi.collectFee(input);
    set((state) => ({
      payments: [payment, ...state.payments],
      subscriptions: [
        subscription,
        ...state.subscriptions.map((s) =>
          s.memberId === member.id && s.status === 'active'
            ? { ...s, status: 'superseded' as const }
            : s
        ),
      ],
      members: state.members.map((m) =>
        m.id === member.id
          ? {
              ...m,
              planId: member.planId,
              nextDueDate: member.nextDueDate,
              status: member.status,
              ptAddon: member.ptAddon,
            }
          : m
      ),
    }));
    return payment;
  },

  addExpense: async (expenseInput) => {
    const { expense } = await gymApi.addExpense(expenseInput);
    set((state) => ({
      expenses: [expense, ...state.expenses],
    }));
    return expense;
  },

  deleteExpense: async (id) => {
    await gymApi.deleteExpense(id);
    set((state) => ({
      expenses: state.expenses.filter((e) => e.id !== id),
    }));
  },

  checkInMember: async (memberId, date) => {
    const result = await gymApi.checkInMember(memberId, date);
    if (result.created) {
      set((state) => ({
        attendance: [result.record, ...state.attendance],
      }));
    }
    return result;
  },

  addPlan: async (planInput) => {
    const { plan } = await gymApi.addPlan(planInput);
    set((state) => ({
      plans: [...state.plans, plan],
    }));
    return plan;
  },

  updatePlan: async (id, patch) => {
    const { plan } = await gymApi.updatePlan(id, patch);
    set((state) => ({
      plans: state.plans.map((p) => (p.id === id ? plan : p)),
    }));
  },

  deletePlan: async (id) => {
    const result = await gymApi.deletePlan(id);
    set((state) => ({
      plans: result.archived
        ? state.plans.map((p) => (p.id === id ? { ...p, active: false } : p))
        : state.plans.filter((p) => p.id !== id),
    }));
    return result;
  },

  addEnquiry: async (input) => {
    const { enquiry } = await gymApi.addEnquiry(input);
    set((state) => ({
      enquiries: [enquiry, ...state.enquiries],
    }));
    return enquiry;
  },

  updateEnquiryStage: async (id, stage) => {
    const { enquiry } = await gymApi.updateEnquiryStage(id, stage);
    set((state) => ({
      enquiries: state.enquiries.map((e) => (e.id === id ? enquiry : e)),
    }));
  },

  convertEnquiryToMember: async (id, trainerId, mode) => {
    const { member, subscription, payment, enquiry } = await gymApi.convertEnquiry(id, trainerId, mode);
    set((state) => ({
      members: [member, ...state.members],
      subscriptions: [subscription, ...state.subscriptions],
      payments: [payment, ...state.payments],
      enquiries: state.enquiries.map((e) => (e.id === id ? enquiry : e)),
    }));
    return member;
  },

  addClass: async (input) => {
    const { gymClass } = await gymApi.addClass(input);
    set((state) => ({
      classes: [...state.classes, gymClass].sort((a, b) => a.title.localeCompare(b.title)),
    }));
    return gymClass;
  },

  updateClass: async (id, patch) => {
    const { gymClass } = await gymApi.updateClass(id, patch);
    set((state) => ({
      classes: state.classes.map((c) => (c.id === id ? gymClass : c)),
    }));
  },

  addClassSession: async (input) => {
    const { session } = await gymApi.addClassSession(input);
    set((state) => ({
      classSessions: [...state.classSessions, session].sort((a, b) =>
        `${a.sessionDate} ${a.startTime}`.localeCompare(`${b.sessionDate} ${b.startTime}`)
      ),
    }));
    return session;
  },

  updateClassSessionStatus: async (id, status) => {
    const { session } = await gymApi.updateClassSessionStatus(id, status);
    set((state) => ({
      classSessions: state.classSessions.map((s) => (s.id === id ? session : s)),
    }));
  },

  bookClass: async (input) => {
    const { booking, updatedEnquiry, waitlisted } = await gymApi.bookClass(input);
    set((state) => ({
      classBookings: [...state.classBookings, booking],
      enquiries: updatedEnquiry
        ? state.enquiries.map((e) => (e.id === updatedEnquiry.id ? updatedEnquiry : e))
        : state.enquiries,
    }));
    return { booking, waitlisted };
  },

  updateBookingStatus: async (id, status) => {
    const { booking, promoted, attendanceCreated } = await gymApi.updateBookingStatus(id, status);
    set((state) => ({
      classBookings: state.classBookings.map((b) => {
        if (b.id === id) return booking;
        if (promoted && b.id === promoted.id) return promoted;
        return b;
      }),
      attendance: attendanceCreated ? [attendanceCreated, ...state.attendance] : state.attendance,
    }));
    return { promoted, attendanceCreated };
  },

  updateSettings: async (patch) => {
    const { settings } = await gymApi.updateSettings(patch);
    set({ settings });
  },

  toggleDarkMode: async () => {
    const nextDark = !get().settings.darkMode;
    set((state) => ({ settings: { ...state.settings, darkMode: nextDark } }));
    try {
      const { settings } = await gymApi.updateSettings({ darkMode: nextDark });
      set({ settings });
    } catch {
      // Keep optimistic toggle in UI if network hiccups
    }
  },

  resetDemoData: async () => {
    set({ isHydrating: true });
    try {
      const data = await gymApi.resetDemo();
      set({
        user: data.user,
        settings: data.settings,
        trainers: data.trainers,
        plans: data.plans,
        members: data.members,
        subscriptions: data.subscriptions,
        payments: data.payments,
        expenses: data.expenses,
        attendance: data.attendance,
        enquiries: data.enquiries,
        classes: data.classes,
        classSessions: data.classSessions,
        classBookings: data.classBookings,
        isHydrating: false,
        isHydrated: true,
        loadError: null,
      });
    } catch (error) {
      set({ isHydrating: false });
      throw error;
    }
  },
}));
