import { addDays, addMonths, format, startOfDay, startOfMonth, subDays, subMonths } from 'date-fns';
import { randomUUID } from 'node:crypto';
import type {
  ExpenseCategory,
  LeadSource,
  LeadStage,
  MemberStatus,
  PaymentMode,
} from '../types/index.ts';
import { generateReceiptNumber } from '../lib/receipt.ts';

function createRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const FIRST_NAMES_M = [
  'Aarav', 'Vivaan', 'Aditya', 'Vihaan', 'Arjun', 'Sai', 'Reyansh', 'Ayaan',
  'Krishna', 'Ishaan', 'Rohan', 'Vikram', 'Siddharth', 'Karan', 'Nikhil',
  'Rahul', 'Varun', 'Pranav', 'Harsh', 'Dev', 'Manish', 'Deepak', 'Suresh',
  'Rajesh', 'Amit', 'Gaurav', 'Tushar', 'Yash', 'Akash', 'Kunal',
];

const FIRST_NAMES_F = [
  'Ananya', 'Diya', 'Priya', 'Sneha', 'Kavya', 'Neha', 'Pooja', 'Riya',
  'Shruti', 'Megha', 'Tanvi', 'Aditi', 'Nisha', 'Swati', 'Komal', 'Aishwarya',
  'Divya', 'Sakshi', 'Bhavna', 'Roshni',
];

const LAST_NAMES = [
  'Sharma', 'Verma', 'Patel', 'Nair', 'Iyer', 'Reddy', 'Kulkarni', 'Deshmukh',
  'Singh', 'Malhotra', 'Joshi', 'Gupta', 'Mehta', 'Kapoor', 'Agarwal', 'Bhatia',
  'Rao', 'Menon', 'Pillai', 'Jain',
];

const AVATAR_COLORS = [
  '#121316', '#F26A1B', '#1F9D6B', '#2C5282', '#9C4221', '#285E61', '#744210', '#4A5568',
];

export const DEFAULT_GYM_SETTINGS = {
  name: 'Body language Gym',
  tagline: 'Fitness & More · Strength · Conditioning',
  address:
    'Sanghvi Garden, A-1, Manpada Road, Near Union Bank, Sagaon, Sudama Nagar, Dombivli East, Thane, Maharashtra 421203',
  phone: '9845011223',
  gstin: '29AABCI4412K1Z5',
  reminderDays: 7,
  whatsappTemplate:
    'Hi {name}, your gym fee of ₹{amount} is due on {date}. Please renew at the desk or via UPI. – {gymName}',
  darkMode: false,
};

export function buildGymSeedRows(gymId: string, referenceDate: Date = new Date()) {
  const rng = createRng(42071);
  const today = startOfDay(referenceDate);
  const prefix = () => `${gymId.slice(0, 8)}-${randomUUID().slice(0, 8)}`;

  const makePhone = () => {
    const firstDigit = ['9', '8', '7'][Math.floor(rng() * 3)];
    let rest = '';
    for (let i = 0; i < 9; i++) rest += Math.floor(rng() * 10);
    return `${firstDigit}${rest}`;
  };

  const trainerRows = [
    {
      id: `${gymId}-trn-1`,
      gymId,
      name: 'Raghavendra Rao',
      specialty: 'Strength & Powerlifting',
      phone: '9845123401',
      avatarColor: '#121316',
      active: true,
    },
    {
      id: `${gymId}-trn-2`,
      gymId,
      name: 'Meera Nair',
      specialty: 'Fat Loss & Mobility',
      phone: '9845123402',
      avatarColor: '#F26A1B',
      active: true,
    },
    {
      id: `${gymId}-trn-3`,
      gymId,
      name: 'Kabir Malhotra',
      specialty: 'HIIT & Functional Conditioning',
      phone: '9845123403',
      avatarColor: '#1F9D6B',
      active: true,
    },
  ];

  const planRows = [
    {
      id: `${gymId}-plan-monthly`,
      gymId,
      name: 'Monthly',
      durationMonths: 1,
      price: 1500,
      admissionFee: 500,
      isAddon: false,
      description: 'Full floor & cardio access billed every 30 days',
      active: true,
    },
    {
      id: `${gymId}-plan-quarterly`,
      gymId,
      name: 'Quarterly',
      durationMonths: 3,
      price: 4000,
      admissionFee: 500,
      isAddon: false,
      description: '3-month transformation commitment with diet check-in',
      active: true,
    },
    {
      id: `${gymId}-plan-halfyearly`,
      gymId,
      name: 'Half-Yearly',
      durationMonths: 6,
      price: 7500,
      admissionFee: 300,
      isAddon: false,
      description: '6-month access plus 2 complimentary body composition scans',
      active: true,
    },
    {
      id: `${gymId}-plan-yearly`,
      gymId,
      name: 'Yearly',
      durationMonths: 12,
      price: 13500,
      admissionFee: 0,
      isAddon: false,
      description: 'Best value annual membership with zero admission fee',
      active: true,
    },
    {
      id: `${gymId}-plan-pt`,
      gymId,
      name: 'Personal Training',
      durationMonths: 1,
      price: 3500,
      admissionFee: 0,
      isAddon: true,
      description: '12 one-on-one coached sessions per month add-on',
      active: true,
    },
  ];

  const corePlans = planRows.filter((p) => !p.isAddon);
  const memberCount = 36;
  const memberRows: Array<{
    id: string;
    gymId: string;
    code: string;
    name: string;
    phone: string;
    email: string | null;
    gender: string;
    planId: string;
    trainerId: string;
    joinDate: string;
    nextDueDate: string;
    status: MemberStatus;
    emergencyContact: string;
    notes: string;
    ptAddon: boolean;
    avatarColor: string;
  }> = [];

  const bodyStatRows: Array<{
    id: string;
    gymId: string;
    memberId: string;
    date: string;
    weightKg: string;
    bodyFatPct: string;
    waistIn: string;
  }> = [];

  const subscriptionRows: Array<{
    id: string;
    gymId: string;
    memberId: string;
    planId: string;
    startDate: string;
    endDate: string;
    status: string;
    includesPt: boolean;
    frozenAt: string | null;
  }> = [];

  const paymentRows: Array<{
    id: string;
    gymId: string;
    receiptNo: string;
    memberId: string;
    subscriptionId: string | null;
    memberName: string;
    planId: string;
    planName: string;
    amount: number;
    discount: number;
    admissionFee: number;
    ptAddonFee: number;
    totalPaid: number;
    mode: PaymentMode;
    date: string;
    periodStart: string;
    periodEnd: string;
    note: string;
  }> = [];

  let receiptSeq = 1001;
  const pickMode = (): PaymentMode => {
    const r = rng();
    if (r < 0.62) return 'UPI';
    if (r < 0.85) return 'Cash';
    return 'Card';
  };

  for (let i = 0; i < memberCount; i++) {
    const isFemale = i % 3 === 1;
    const first = isFemale
      ? FIRST_NAMES_F[i % FIRST_NAMES_F.length]
      : FIRST_NAMES_M[i % FIRST_NAMES_M.length];
    const last = LAST_NAMES[(i * 3 + Math.floor(rng() * 5)) % LAST_NAMES.length];
    const name = `${first} ${last}`;
    const plan = corePlans[i % corePlans.length];
    const trainer = trainerRows[i % trainerRows.length];
    const ptAddon = i % 6 === 0;
    const memberId = `${gymId}-mem-${String(i + 1).padStart(3, '0')}`;
    const joinDate = format(subDays(today, 25 + Math.floor(rng() * 140)), 'yyyy-MM-dd');

    let nextDueDate: string;
    let status: MemberStatus = 'active';
    let subStatus = 'active';
    if (i < 6) {
      // Overdue
      nextDueDate = format(subDays(today, 2 + (i % 9)), 'yyyy-MM-dd');
      status = 'expired';
      subStatus = 'expired';
    } else if (i < 13) {
      // Due soon
      nextDueDate = format(addDays(today, i - 6), 'yyyy-MM-dd');
      status = 'expiring';
      subStatus = 'active';
    } else if (i === 34) {
      nextDueDate = format(addDays(today, 18), 'yyyy-MM-dd');
      status = 'frozen';
      subStatus = 'frozen';
    } else {
      nextDueDate = format(addDays(today, 10 + Math.floor(rng() * 40)), 'yyyy-MM-dd');
      status = 'active';
      subStatus = 'active';
    }

    memberRows.push({
      id: memberId,
      gymId,
      code: `IP-${1001 + i}`,
      name,
      phone: makePhone(),
      email: `${first.toLowerCase()}.${last.toLowerCase()}@example.com`,
      gender: isFemale ? 'F' : 'M',
      planId: plan.id,
      trainerId: trainer.id,
      joinDate,
      nextDueDate,
      status,
      emergencyContact: makePhone(),
      notes: ptAddon ? 'Enrolled in 1:1 personal training batch' : 'Prefers morning slot',
      ptAddon,
      avatarColor: AVATAR_COLORS[i % AVATAR_COLORS.length],
    });

    const baseWeight = isFemale ? 56 + (i % 14) : 70 + (i % 20);
    bodyStatRows.push(
      {
        id: `${memberId}-bs-1`,
        gymId,
        memberId,
        date: format(subDays(today, 30), 'yyyy-MM-dd'),
        weightKg: (baseWeight + 1.4).toFixed(1),
        bodyFatPct: (isFemale ? 25.5 : 19.2).toFixed(1),
        waistIn: (isFemale ? 30.2 : 34.0).toFixed(1),
      },
      {
        id: `${memberId}-bs-2`,
        gymId,
        memberId,
        date: format(subDays(today, 4), 'yyyy-MM-dd'),
        weightKg: baseWeight.toFixed(1),
        bodyFatPct: (isFemale ? 24.4 : 18.0).toFixed(1),
        waistIn: (isFemale ? 29.4 : 33.1).toFixed(1),
      }
    );

    const subStart = format(subMonths(new Date(nextDueDate), plan.durationMonths), 'yyyy-MM-dd');
    const subId = `${memberId}-sub-1`;
    subscriptionRows.push({
      id: subId,
      gymId,
      memberId,
      planId: plan.id,
      startDate: subStart,
      endDate: nextDueDate,
      status: subStatus,
      includesPt: ptAddon,
      frozenAt: subStatus === 'frozen' ? format(subDays(today, 5), 'yyyy-MM-dd') : null,
    });

    // Record recent payment for analytics
    const payDateObj = i < 18 ? subDays(today, 3 + (i % 18)) : subDays(today, 32 + (i % 120));
    const payDate = format(payDateObj, 'yyyy-MM-dd');
    const ptFee = ptAddon ? 3500 : 0;
    const discount = i % 5 === 0 ? 250 : 0;
    const totalPaid = Math.max(0, plan.price + ptFee - discount);
    paymentRows.push({
      id: `${gymId}-pay-${receiptSeq}`,
      gymId,
      receiptNo: generateReceiptNumber(receiptSeq, payDate),
      memberId,
      subscriptionId: subId,
      memberName: name,
      planId: plan.id,
      planName: plan.name,
      amount: plan.price,
      discount,
      admissionFee: 0,
      ptAddonFee: ptFee,
      totalPaid,
      mode: pickMode(),
      date: payDate,
      periodStart: payDate,
      periodEnd: format(addMonths(payDateObj, plan.durationMonths), 'yyyy-MM-dd'),
      note: 'Membership renewal',
    });
    receiptSeq++;
  }

  // Monthly expenses across last 4 months
  const expenseRows: Array<{
    id: string;
    gymId: string;
    title: string;
    category: ExpenseCategory;
    amount: number;
    date: string;
    mode: PaymentMode;
    note: string;
    recurring: boolean;
  }> = [];

  for (let m = 0; m < 4; m++) {
    const monthDate = startOfMonth(subMonths(today, m));
    const monthTag = format(monthDate, 'MMM yyyy');
    expenseRows.push(
      {
        id: `${gymId}-exp-${m}-rent`,
        gymId,
        title: `Studio Rent (${monthTag})`,
        category: 'Rent',
        amount: 28000,
        date: format(addDays(monthDate, 1), 'yyyy-MM-dd'),
        mode: 'UPI',
        note: 'Monthly commercial lease',
        recurring: true,
      },
      {
        id: `${gymId}-exp-${m}-sal`,
        gymId,
        title: `Trainer Salaries (${monthTag})`,
        category: 'Salaries',
        amount: 34000,
        date: format(addDays(monthDate, 4), 'yyyy-MM-dd'),
        mode: 'UPI',
        note: '3 coaches payroll',
        recurring: true,
      },
      {
        id: `${gymId}-exp-${m}-elec`,
        gymId,
        title: `Electricity & AC (${monthTag})`,
        category: 'Electricity',
        amount: 6400 + m * 350,
        date: format(addDays(monthDate, 8), 'yyyy-MM-dd'),
        mode: 'Card',
        note: 'BESCOM commercial meter',
        recurring: true,
      }
    );
  }

  // Recent 14 days attendance
  const attendanceRows: Array<{
    id: string;
    gymId: string;
    memberId: string;
    date: string;
    checkInTime: string;
  }> = [];
  for (let d = 0; d < 14; d++) {
    const iso = format(subDays(today, d), 'yyyy-MM-dd');
    const seen = new Set<string>();
    const count = 8 + (d % 6);
    for (let j = 0; j < count; j++) {
      const m = memberRows[(d * 5 + j * 3) % memberRows.length];
      if (m.status === 'frozen' || seen.has(m.id)) continue;
      seen.add(m.id);
      attendanceRows.push({
        id: `${gymId}-att-${d}-${j}`,
        gymId,
        memberId: m.id,
        date: iso,
        checkInTime: `0${6 + (j % 3)}:${String((j * 13) % 60).padStart(2, '0')}`,
      });
    }
  }

  // Enquiries
  const leadSeed: Array<{
    name: string;
    source: LeadSource;
    stage: LeadStage;
    planKey: string;
    daysAgo: number;
    note: string;
  }> = [
    { name: 'Rishabh Kulkarni', source: 'Walk-in', stage: 'new', planKey: 'quarterly', daysAgo: 0, note: 'Visited evening 6 PM, wants fat loss coaching' },
    { name: 'Shreya Banerjee', source: 'Instagram', stage: 'trial', planKey: 'monthly', daysAgo: 1, note: 'Booked complimentary HIIT trial session' },
    { name: 'Atharv Deshpande', source: 'Referral', stage: 'contacted', planKey: 'halfyearly', daysAgo: 2, note: 'Referred by Aarav Sharma, requested weekend trial' },
    { name: 'Nandini Gowda', source: 'Google', stage: 'trial', planKey: 'quarterly', daysAgo: 3, note: 'Attended Day 1 trial with Meera Nair' },
    { name: 'Pratik Bhosale', source: 'Walk-in', stage: 'trial', planKey: 'yearly', daysAgo: 2, note: 'Interested in Annual plan + Strength batch' },
    { name: 'Zoya Khan', source: 'Instagram', stage: 'contacted', planKey: 'monthly', daysAgo: 4, note: 'Asked for morning Mobility & Yoga trial' },
    { name: 'Dia Chatterjee', source: 'Walk-in', stage: 'new', planKey: 'quarterly', daysAgo: 0, note: 'Enquired about ladies strength batch' },
    { name: 'Mayur Shetty', source: 'Google', stage: 'new', planKey: 'quarterly', daysAgo: 1, note: 'Lives 500m away, evening slot' },
  ];

  const enquiryRows = leadSeed.map((lead, idx) => ({
    id: `${gymId}-enq-${idx + 1}`,
    gymId,
    name: lead.name,
    phone: makePhone(),
    source: lead.source,
    interestedPlanId: `${gymId}-plan-${lead.planKey}`,
    stage: lead.stage,
    notes: lead.note,
    createdAt: format(subDays(today, lead.daysAgo), 'yyyy-MM-dd'),
    followUpDate: format(addDays(today, idx % 3), 'yyyy-MM-dd'),
    convertedMemberId: null,
  }));

  // Group Class Templates
  const classRows = [
    {
      id: `${gymId}-cls-hiit`,
      gymId,
      trainerId: trainerRows[2].id,
      title: 'HIIT Burn 45',
      category: 'HIIT',
      description: 'High-intensity interval conditioning with kettlebells, sleds, and air bikes.',
      durationMinutes: 45,
      capacity: 14,
      room: 'Turf Zone',
      active: true,
    },
    {
      id: `${gymId}-cls-strength`,
      gymId,
      trainerId: trainerRows[0].id,
      title: 'Barbell Foundations',
      category: 'Strength',
      description: 'Coached squat, hinge, press, and pull mechanics for all levels.',
      durationMinutes: 60,
      capacity: 10,
      room: 'Powerlifting Bay',
      active: true,
    },
    {
      id: `${gymId}-cls-mobility`,
      gymId,
      trainerId: trainerRows[1].id,
      title: 'Mobility & Core Flow',
      category: 'Mobility',
      description: 'Joint decompression, thoracic mobility, and deep core stability work.',
      durationMinutes: 50,
      capacity: 16,
      room: 'Mind & Body Studio',
      active: true,
    },
    {
      id: `${gymId}-cls-circuit`,
      gymId,
      trainerId: trainerRows[2].id,
      title: 'Athletic Circuit',
      category: 'Conditioning',
      description: 'Team-style EMOM and metabolic finisher circuit.',
      durationMinutes: 60,
      capacity: 12,
      room: 'Main Studio',
      active: true,
    },
    {
      id: `${gymId}-cls-fatloss`,
      gymId,
      trainerId: trainerRows[1].id,
      title: 'Metcon Sculpt',
      category: 'Fat Loss',
      description: 'Low-impact metabolic strength pairing dumbbells with tempo reps.',
      durationMinutes: 50,
      capacity: 14,
      room: 'Main Studio',
      active: true,
    },
  ];

  // Upcoming 7 days of class sessions
  const sessionRows: Array<{
    id: string;
    gymId: string;
    classId: string;
    trainerId: string;
    sessionDate: string;
    startTime: string;
    endTime: string;
    capacity: number;
    room: string;
    status: string;
  }> = [];

  const templateSlots = [
    { cls: classRows[0], start: '07:00', end: '07:45' },
    { cls: classRows[1], start: '08:30', end: '09:30' },
    { cls: classRows[2], start: '18:00', end: '18:50' },
    { cls: classRows[3], start: '19:15', end: '20:15' },
    { cls: classRows[4], start: '10:00', end: '10:50' },
  ];

  for (let d = 0; d < 7; d++) {
    const sessionDate = format(addDays(today, d), 'yyyy-MM-dd');
    const dailySlots = d % 2 === 0
      ? [templateSlots[0], templateSlots[1], templateSlots[2]]
      : [templateSlots[4], templateSlots[0], templateSlots[3]];
    dailySlots.forEach((slot, idx) => {
      sessionRows.push({
        id: `${gymId}-ses-d${d}-${idx}`,
        gymId,
        classId: slot.cls.id,
        trainerId: slot.cls.trainerId,
        sessionDate,
        startTime: slot.start,
        endTime: slot.end,
        capacity: slot.cls.capacity,
        room: slot.cls.room,
        status: 'scheduled',
      });
    });
  }

  // Sample Member & Trial Bookings
  const bookingRows: Array<{
    id: string;
    gymId: string;
    sessionId: string;
    bookingType: string;
    memberId: string | null;
    enquiryId: string | null;
    guestName: string | null;
    guestPhone: string | null;
    status: string;
    notes: string;
    cancelledAt: Date | null;
  }> = [
    // Today session 0 members
    {
      id: `${gymId}-bk-${prefix()}`,
      gymId,
      sessionId: sessionRows[0].id,
      bookingType: 'member',
      memberId: memberRows[0].id,
      enquiryId: null,
      guestName: null,
      guestPhone: null,
      status: 'booked',
      notes: '',
      cancelledAt: null,
    },
    {
      id: `${gymId}-bk-${prefix()}`,
      gymId,
      sessionId: sessionRows[0].id,
      bookingType: 'member',
      memberId: memberRows[1].id,
      enquiryId: null,
      guestName: null,
      guestPhone: null,
      status: 'attended',
      notes: '',
      cancelledAt: null,
    },
    {
      id: `${gymId}-bk-${prefix()}`,
      gymId,
      sessionId: sessionRows[0].id,
      bookingType: 'member',
      memberId: memberRows[2].id,
      enquiryId: null,
      guestName: null,
      guestPhone: null,
      status: 'booked',
      notes: '',
      cancelledAt: null,
    },
    // Trial bookings linked to enquiries
    {
      id: `${gymId}-bk-${prefix()}`,
      gymId,
      sessionId: sessionRows[0].id,
      bookingType: 'trial',
      memberId: null,
      enquiryId: enquiryRows[1].id,
      guestName: enquiryRows[1].name,
      guestPhone: enquiryRows[1].phone,
      status: 'booked',
      notes: 'Complimentary HIIT trial via Instagram DM',
      cancelledAt: null,
    },
    {
      id: `${gymId}-bk-${prefix()}`,
      gymId,
      sessionId: sessionRows[1].id,
      bookingType: 'trial',
      memberId: null,
      enquiryId: enquiryRows[4].id,
      guestName: enquiryRows[4].name,
      guestPhone: enquiryRows[4].phone,
      status: 'booked',
      notes: 'Interested in Annual plan + Barbell coaching',
      cancelledAt: null,
    },
    {
      id: `${gymId}-bk-${prefix()}`,
      gymId,
      sessionId: sessionRows[2].id,
      bookingType: 'trial',
      memberId: null,
      enquiryId: enquiryRows[3].id,
      guestName: enquiryRows[3].name,
      guestPhone: enquiryRows[3].phone,
      status: 'attended',
      notes: 'Loved the mobility session; follow up for Quarterly close',
      cancelledAt: null,
    },
    {
      id: `${gymId}-bk-${prefix()}`,
      gymId,
      sessionId: sessionRows[3].id,
      bookingType: 'member',
      memberId: memberRows[3].id,
      enquiryId: null,
      guestName: null,
      guestPhone: null,
      status: 'booked',
      notes: '',
      cancelledAt: null,
    },
    {
      id: `${gymId}-bk-${prefix()}`,
      gymId,
      sessionId: sessionRows[3].id,
      bookingType: 'trial',
      memberId: null,
      enquiryId: enquiryRows[5].id,
      guestName: enquiryRows[5].name,
      guestPhone: enquiryRows[5].phone,
      status: 'booked',
      notes: 'Walk-in guest requesting evening trial',
      cancelledAt: null,
    },
  ];

  return {
    trainerRows,
    planRows,
    memberRows,
    bodyStatRows,
    subscriptionRows,
    paymentRows,
    expenseRows,
    attendanceRows,
    enquiryRows,
    classRows,
    sessionRows,
    bookingRows,
    receiptSeq,
    memberSeq: 1000 + memberRows.length,
  };
}
