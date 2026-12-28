import {
  boolean,
  index,
  integer,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default('Gym Owner'),
  role: text('role').notNull().default('owner'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const gyms = pgTable('gyms', {
  id: text('id').primaryKey(),
  ownerUserId: integer('owner_user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  tagline: text('tagline').notNull().default('Strength · Conditioning · Transformation'),
  address: text('address').notNull().default(''),
  phone: text('phone').notNull().default(''),
  gstin: text('gstin').notNull().default(''),
  ownerName: text('owner_name').notNull().default('Gym Owner'),
  reminderDays: integer('reminder_days').notNull().default(7),
  whatsappTemplate: text('whatsapp_template').notNull(),
  darkMode: boolean('dark_mode').notNull().default(false),
  receiptSeq: integer('receipt_seq').notNull().default(1000),
  memberSeq: integer('member_seq').notNull().default(1000),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const trainers = pgTable(
  'trainers',
  {
    id: text('id').primaryKey(),
    gymId: text('gym_id')
      .notNull()
      .references(() => gyms.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    specialty: text('specialty').notNull(),
    phone: text('phone').notNull(),
    avatarColor: text('avatar_color').notNull().default('#121316'),
    active: boolean('active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_trainers_gym').on(table.gymId)]
);

export const membershipPlans = pgTable(
  'membership_plans',
  {
    id: text('id').primaryKey(),
    gymId: text('gym_id')
      .notNull()
      .references(() => gyms.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    durationMonths: integer('duration_months').notNull(),
    price: integer('price').notNull(),
    admissionFee: integer('admission_fee').notNull().default(0),
    isAddon: boolean('is_addon').notNull().default(false),
    description: text('description').notNull().default(''),
    active: boolean('active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_plans_gym').on(table.gymId)]
);

export const members = pgTable(
  'members',
  {
    id: text('id').primaryKey(),
    gymId: text('gym_id')
      .notNull()
      .references(() => gyms.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    name: text('name').notNull(),
    phone: text('phone').notNull(),
    email: text('email'),
    gender: text('gender').notNull(),
    planId: text('plan_id')
      .notNull()
      .references(() => membershipPlans.id, { onDelete: 'restrict' }),
    trainerId: text('trainer_id')
      .notNull()
      .references(() => trainers.id, { onDelete: 'restrict' }),
    joinDate: text('join_date').notNull(), // YYYY-MM-DD
    nextDueDate: text('next_due_date').notNull(), // YYYY-MM-DD
    status: text('status').notNull().default('active'),
    emergencyContact: text('emergency_contact').notNull(),
    notes: text('notes').notNull().default(''),
    ptAddon: boolean('pt_addon').notNull().default(false),
    avatarColor: text('avatar_color').notNull().default('#121316'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_members_gym_code').on(table.gymId, table.code),
    index('idx_members_gym_status').on(table.gymId, table.status),
  ]
);

export const memberBodyStats = pgTable(
  'member_body_stats',
  {
    id: text('id').primaryKey(),
    gymId: text('gym_id')
      .notNull()
      .references(() => gyms.id, { onDelete: 'cascade' }),
    memberId: text('member_id')
      .notNull()
      .references(() => members.id, { onDelete: 'cascade' }),
    date: text('date').notNull(), // YYYY-MM-DD
    weightKg: numeric('weight_kg', { precision: 5, scale: 2 }).notNull(),
    bodyFatPct: numeric('body_fat_pct', { precision: 4, scale: 2 }),
    waistIn: numeric('waist_in', { precision: 5, scale: 2 }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_body_stats_member').on(table.memberId, table.date)]
);

export const subscriptions = pgTable(
  'subscriptions',
  {
    id: text('id').primaryKey(),
    gymId: text('gym_id')
      .notNull()
      .references(() => gyms.id, { onDelete: 'cascade' }),
    memberId: text('member_id')
      .notNull()
      .references(() => members.id, { onDelete: 'cascade' }),
    planId: text('plan_id')
      .notNull()
      .references(() => membershipPlans.id, { onDelete: 'restrict' }),
    startDate: text('start_date').notNull(), // YYYY-MM-DD
    endDate: text('end_date').notNull(), // YYYY-MM-DD
    status: text('status').notNull().default('active'),
    includesPt: boolean('includes_pt').notNull().default(false),
    frozenAt: text('frozen_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_subs_gym_status_end').on(table.gymId, table.status, table.endDate),
    index('idx_subs_member').on(table.memberId, table.endDate),
  ]
);

export const payments = pgTable(
  'payments',
  {
    id: text('id').primaryKey(),
    gymId: text('gym_id')
      .notNull()
      .references(() => gyms.id, { onDelete: 'cascade' }),
    receiptNo: text('receipt_no').notNull(),
    memberId: text('member_id')
      .notNull()
      .references(() => members.id, { onDelete: 'cascade' }),
    subscriptionId: text('subscription_id').references(() => subscriptions.id, {
      onDelete: 'set null',
    }),
    memberName: text('member_name').notNull(),
    planId: text('plan_id')
      .notNull()
      .references(() => membershipPlans.id, { onDelete: 'restrict' }),
    planName: text('plan_name').notNull(),
    amount: integer('amount').notNull(),
    discount: integer('discount').notNull().default(0),
    admissionFee: integer('admission_fee').notNull().default(0),
    ptAddonFee: integer('pt_addon_fee').notNull().default(0),
    totalPaid: integer('total_paid').notNull(),
    mode: text('mode').notNull(),
    date: text('date').notNull(), // YYYY-MM-DD
    periodStart: text('period_start').notNull(),
    periodEnd: text('period_end').notNull(),
    note: text('note'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_payments_gym_receipt').on(table.gymId, table.receiptNo),
    index('idx_payments_gym_date').on(table.gymId, table.date),
  ]
);

export const expenses = pgTable(
  'expenses',
  {
    id: text('id').primaryKey(),
    gymId: text('gym_id')
      .notNull()
      .references(() => gyms.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    category: text('category').notNull(),
    amount: integer('amount').notNull(),
    date: text('date').notNull(), // YYYY-MM-DD
    mode: text('mode').notNull(),
    note: text('note').notNull().default(''),
    recurring: boolean('recurring').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_expenses_gym_date').on(table.gymId, table.date)]
);

export const attendanceRecords = pgTable(
  'attendance_records',
  {
    id: text('id').primaryKey(),
    gymId: text('gym_id')
      .notNull()
      .references(() => gyms.id, { onDelete: 'cascade' }),
    memberId: text('member_id')
      .notNull()
      .references(() => members.id, { onDelete: 'cascade' }),
    date: text('date').notNull(), // YYYY-MM-DD
    checkInTime: text('check_in_time').notNull(), // HH:mm
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_attendance_member_date').on(table.memberId, table.date),
    index('idx_attendance_gym_date').on(table.gymId, table.date),
  ]
);

export const enquiries = pgTable(
  'enquiries',
  {
    id: text('id').primaryKey(),
    gymId: text('gym_id')
      .notNull()
      .references(() => gyms.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    phone: text('phone').notNull(),
    source: text('source').notNull(),
    interestedPlanId: text('interested_plan_id')
      .notNull()
      .references(() => membershipPlans.id, { onDelete: 'restrict' }),
    stage: text('stage').notNull().default('new'),
    notes: text('notes').notNull().default(''),
    createdAt: text('created_at').notNull(), // YYYY-MM-DD
    followUpDate: text('follow_up_date').notNull(), // YYYY-MM-DD
    convertedMemberId: text('converted_member_id').references(() => members.id, {
      onDelete: 'set null',
    }),
  },
  (table) => [index('idx_enquiries_gym_stage').on(table.gymId, table.stage)]
);

export const classes = pgTable(
  'classes',
  {
    id: text('id').primaryKey(),
    gymId: text('gym_id')
      .notNull()
      .references(() => gyms.id, { onDelete: 'cascade' }),
    trainerId: text('trainer_id')
      .notNull()
      .references(() => trainers.id, { onDelete: 'restrict' }),
    title: text('title').notNull(),
    category: text('category').notNull(),
    description: text('description').notNull().default(''),
    durationMinutes: integer('duration_minutes').notNull().default(60),
    capacity: integer('capacity').notNull().default(16),
    room: text('room').notNull().default('Main Studio'),
    active: boolean('active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_classes_gym').on(table.gymId)]
);

export const classSessions = pgTable(
  'class_sessions',
  {
    id: text('id').primaryKey(),
    gymId: text('gym_id')
      .notNull()
      .references(() => gyms.id, { onDelete: 'cascade' }),
    classId: text('class_id')
      .notNull()
      .references(() => classes.id, { onDelete: 'cascade' }),
    trainerId: text('trainer_id')
      .notNull()
      .references(() => trainers.id, { onDelete: 'restrict' }),
    sessionDate: text('session_date').notNull(), // YYYY-MM-DD
    startTime: text('start_time').notNull(), // HH:mm
    endTime: text('end_time').notNull(), // HH:mm
    capacity: integer('capacity').notNull(),
    room: text('room').notNull().default('Main Studio'),
    status: text('status').notNull().default('scheduled'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_sessions_gym_date').on(table.gymId, table.sessionDate)]
);

export const classBookings = pgTable(
  'class_bookings',
  {
    id: text('id').primaryKey(),
    gymId: text('gym_id')
      .notNull()
      .references(() => gyms.id, { onDelete: 'cascade' }),
    sessionId: text('session_id')
      .notNull()
      .references(() => classSessions.id, { onDelete: 'cascade' }),
    bookingType: text('booking_type').notNull().default('member'), // member | trial
    memberId: text('member_id').references(() => members.id, { onDelete: 'cascade' }),
    enquiryId: text('enquiry_id').references(() => enquiries.id, { onDelete: 'set null' }),
    guestName: text('guest_name'),
    guestPhone: text('guest_phone'),
    status: text('status').notNull().default('booked'), // booked | waitlisted | attended | cancelled | no_show
    notes: text('notes').notNull().default(''),
    bookedAt: timestamp('booked_at').defaultNow().notNull(),
    cancelledAt: timestamp('cancelled_at'),
  },
  (table) => [
    index('idx_bookings_session_status').on(table.sessionId, table.status),
    index('idx_bookings_gym_type').on(table.gymId, table.bookingType),
    index('idx_bookings_member').on(table.memberId),
  ]
);
