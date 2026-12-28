import { and, asc, desc, eq, ne, sql } from 'drizzle-orm';
import { format } from 'date-fns';
import { randomUUID } from 'node:crypto';
import { db } from './index.ts';
import {
  attendanceRecords,
  classBookings,
  classes,
  classSessions,
  enquiries,
  expenses,
  gyms,
  memberBodyStats,
  members,
  membershipPlans,
  payments,
  subscriptions,
  trainers,
  users,
} from './schema.ts';
import { buildGymSeedRows, DEFAULT_GYM_SETTINGS } from './seedServer.ts';
import { computeExtendedDueDate } from '../lib/feeStatus.ts';
import { generateReceiptNumber } from '../lib/receipt.ts';
import type {
  AuthUser,
  BookingStatus,
  BookingType,
  ExpenseCategory,
  GymBootstrapPayload,
  GymSettings,
  LeadSource,
  LeadStage,
  MemberStatus,
  PaymentMode,
  SessionStatus,
  SubscriptionStatus,
  UserRole,
} from '../types/index.ts';

const AVATAR_PALETTE = ['#121316', '#F26A1B', '#1F9D6B', '#2C5282', '#9C4221', '#285E61'];

function sanitizeDbError(message: string, error: unknown): never {
  console.error(message, error);
  throw new Error('Database request failed. Please try again.', { cause: error });
}

export async function getOrCreateUserAndGym(
  uid: string,
  email: string,
  displayName?: string
): Promise<AuthUser> {
  try {
    const safeEmail = email || `${uid}@users.local`;
    const safeName = (displayName || safeEmail.split('@')[0] || 'Gym Owner').trim();

    const [userRow] = await db
      .insert(users)
      .values({
        uid,
        email: safeEmail,
        displayName: safeName,
        role: 'owner',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email: safeEmail, displayName: safeName },
      })
      .returning();

    const gymId = `gym-${userRow.id}`;
    const existingGym = await db.select().from(gyms).where(eq(gyms.id, gymId)).limit(1);

    if (existingGym.length === 0) {
      await db.transaction(async (tx) => {
        const seed = buildGymSeedRows(gymId);
        await tx
          .insert(gyms)
          .values({
            id: gymId,
            ownerUserId: userRow.id,
            name: DEFAULT_GYM_SETTINGS.name,
            tagline: DEFAULT_GYM_SETTINGS.tagline,
            address: DEFAULT_GYM_SETTINGS.address,
            phone: DEFAULT_GYM_SETTINGS.phone,
            gstin: DEFAULT_GYM_SETTINGS.gstin,
            ownerName: safeName,
            reminderDays: DEFAULT_GYM_SETTINGS.reminderDays,
            whatsappTemplate: DEFAULT_GYM_SETTINGS.whatsappTemplate,
            darkMode: DEFAULT_GYM_SETTINGS.darkMode,
            receiptSeq: seed.receiptSeq,
            memberSeq: seed.memberSeq,
          })
          .onConflictDoNothing();

        const created = await tx.select().from(trainers).where(eq(trainers.gymId, gymId)).limit(1);
        if (created.length === 0) {
          await tx.insert(trainers).values(seed.trainerRows);
          await tx.insert(membershipPlans).values(seed.planRows);
          await tx.insert(members).values(seed.memberRows);
          await tx.insert(memberBodyStats).values(seed.bodyStatRows);
          await tx.insert(subscriptions).values(seed.subscriptionRows);
          await tx.insert(payments).values(seed.paymentRows);
          await tx.insert(expenses).values(seed.expenseRows);
          await tx.insert(attendanceRecords).values(seed.attendanceRows);
          await tx.insert(enquiries).values(seed.enquiryRows);
          await tx.insert(classes).values(seed.classRows);
          await tx.insert(classSessions).values(seed.sessionRows);
          await tx.insert(classBookings).values(seed.bookingRows);
        }
      });
    }

    return {
      id: userRow.id,
      uid: userRow.uid,
      email: userRow.email,
      displayName: userRow.displayName,
      role: userRow.role as UserRole,
      gymId,
    };
  } catch (error) {
    sanitizeDbError('Failed to upsert user and gym workspace:', error);
  }
}

export async function getGymBootstrap(user: AuthUser): Promise<GymBootstrapPayload> {
  try {
    const [gymRows, trainerRows, planRows, memberRows, statRows, subRows, paymentRows, expenseRows, attendanceRows, enquiryRows, classRows, sessionRows, bookingRows] =
      await Promise.all([
        db.select().from(gyms).where(eq(gyms.id, user.gymId)).limit(1),
        db.select().from(trainers).where(eq(trainers.gymId, user.gymId)).orderBy(asc(trainers.name)),
        db.select().from(membershipPlans).where(eq(membershipPlans.gymId, user.gymId)).orderBy(asc(membershipPlans.durationMonths)),
        db.select().from(members).where(eq(members.gymId, user.gymId)).orderBy(desc(members.createdAt)),
        db.select().from(memberBodyStats).where(eq(memberBodyStats.gymId, user.gymId)).orderBy(asc(memberBodyStats.date)),
        db.select().from(subscriptions).where(eq(subscriptions.gymId, user.gymId)).orderBy(desc(subscriptions.endDate)),
        db.select().from(payments).where(eq(payments.gymId, user.gymId)).orderBy(desc(payments.date), desc(payments.createdAt)),
        db.select().from(expenses).where(eq(expenses.gymId, user.gymId)).orderBy(desc(expenses.date), desc(expenses.createdAt)),
        db.select().from(attendanceRecords).where(eq(attendanceRecords.gymId, user.gymId)).orderBy(desc(attendanceRecords.date), desc(attendanceRecords.checkInTime)),
        db.select().from(enquiries).where(eq(enquiries.gymId, user.gymId)).orderBy(desc(enquiries.createdAt)),
        db.select().from(classes).where(eq(classes.gymId, user.gymId)).orderBy(asc(classes.title)),
        db.select().from(classSessions).where(eq(classSessions.gymId, user.gymId)).orderBy(asc(classSessions.sessionDate), asc(classSessions.startTime)),
        db.select().from(classBookings).where(eq(classBookings.gymId, user.gymId)).orderBy(asc(classBookings.bookedAt)),
      ]);

    const gym = gymRows[0];
    if (!gym) {
      throw new Error('Gym workspace not found.');
    }

    const statsByMember = new Map<string, Array<{ id: string; date: string; weightKg: number; bodyFatPct?: number; waistIn?: number }>>();
    for (const s of statRows) {
      const list = statsByMember.get(s.memberId) ?? [];
      list.push({
        id: s.id,
        date: s.date,
        weightKg: Number(s.weightKg),
        bodyFatPct: s.bodyFatPct ? Number(s.bodyFatPct) : undefined,
        waistIn: s.waistIn ? Number(s.waistIn) : undefined,
      });
      statsByMember.set(s.memberId, list);
    }

    return {
      user,
      settings: {
        gymName: gym.name,
        tagline: gym.tagline,
        address: gym.address,
        phone: gym.phone,
        gstin: gym.gstin,
        ownerName: gym.ownerName,
        reminderDays: gym.reminderDays,
        whatsappTemplate: gym.whatsappTemplate,
        darkMode: gym.darkMode,
      },
      trainers: trainerRows.map((t) => ({
        id: t.id,
        name: t.name,
        specialty: t.specialty,
        phone: t.phone,
        avatarColor: t.avatarColor,
      })),
      plans: planRows.map((p) => ({
        id: p.id,
        name: p.name,
        durationMonths: p.durationMonths,
        price: p.price,
        admissionFee: p.admissionFee,
        isAddon: p.isAddon,
        description: p.description,
        active: p.active,
      })),
      members: memberRows.map((m) => ({
        id: m.id,
        code: m.code,
        name: m.name,
        phone: m.phone,
        email: m.email ?? undefined,
        gender: m.gender as 'M' | 'F' | 'Other',
        planId: m.planId,
        trainerId: m.trainerId,
        joinDate: m.joinDate,
        nextDueDate: m.nextDueDate,
        status: m.status as MemberStatus,
        emergencyContact: m.emergencyContact,
        notes: m.notes,
        bodyStats: statsByMember.get(m.id) ?? [],
        ptAddon: m.ptAddon,
        avatarColor: m.avatarColor,
      })),
      subscriptions: subRows.map((s) => ({
        id: s.id,
        memberId: s.memberId,
        planId: s.planId,
        startDate: s.startDate,
        endDate: s.endDate,
        status: s.status as SubscriptionStatus,
        includesPt: s.includesPt,
        frozenAt: s.frozenAt ?? undefined,
        createdAt: s.createdAt.toISOString(),
      })),
      payments: paymentRows.map((p) => ({
        id: p.id,
        receiptNo: p.receiptNo,
        memberId: p.memberId,
        subscriptionId: p.subscriptionId ?? undefined,
        memberName: p.memberName,
        planId: p.planId,
        planName: p.planName,
        amount: p.amount,
        discount: p.discount,
        admissionFee: p.admissionFee,
        ptAddonFee: p.ptAddonFee,
        totalPaid: p.totalPaid,
        mode: p.mode as PaymentMode,
        date: p.date,
        periodStart: p.periodStart,
        periodEnd: p.periodEnd,
        note: p.note ?? undefined,
      })),
      expenses: expenseRows.map((e) => ({
        id: e.id,
        title: e.title,
        category: e.category as ExpenseCategory,
        amount: e.amount,
        date: e.date,
        mode: e.mode as PaymentMode,
        note: e.note,
        recurring: e.recurring,
      })),
      attendance: attendanceRows.map((a) => ({
        id: a.id,
        memberId: a.memberId,
        date: a.date,
        checkInTime: a.checkInTime,
      })),
      enquiries: enquiryRows.map((e) => ({
        id: e.id,
        name: e.name,
        phone: e.phone,
        source: e.source as LeadSource,
        interestedPlanId: e.interestedPlanId,
        stage: e.stage as LeadStage,
        notes: e.notes,
        createdAt: e.createdAt,
        followUpDate: e.followUpDate,
        convertedMemberId: e.convertedMemberId ?? undefined,
      })),
      classes: classRows.map((c) => ({
        id: c.id,
        trainerId: c.trainerId,
        title: c.title,
        category: c.category,
        description: c.description,
        durationMinutes: c.durationMinutes,
        capacity: c.capacity,
        room: c.room,
        active: c.active,
      })),
      classSessions: sessionRows.map((s) => ({
        id: s.id,
        classId: s.classId,
        trainerId: s.trainerId,
        sessionDate: s.sessionDate,
        startTime: s.startTime,
        endTime: s.endTime,
        capacity: s.capacity,
        room: s.room,
        status: s.status as SessionStatus,
      })),
      classBookings: bookingRows.map((b) => ({
        id: b.id,
        sessionId: b.sessionId,
        bookingType: b.bookingType as BookingType,
        memberId: b.memberId ?? undefined,
        enquiryId: b.enquiryId ?? undefined,
        guestName: b.guestName ?? undefined,
        guestPhone: b.guestPhone ?? undefined,
        status: b.status as BookingStatus,
        notes: b.notes,
        bookedAt: b.bookedAt.toISOString(),
        cancelledAt: b.cancelledAt ? b.cancelledAt.toISOString() : undefined,
      })),
    };
  } catch (error) {
    sanitizeDbError('Failed to fetch gym bootstrap payload:', error);
  }
}

export async function resetGymDemoData(user: AuthUser): Promise<GymBootstrapPayload> {
  try {
    await db.transaction(async (tx) => {
      await tx.delete(classBookings).where(eq(classBookings.gymId, user.gymId));
      await tx.delete(classSessions).where(eq(classSessions.gymId, user.gymId));
      await tx.delete(classes).where(eq(classes.gymId, user.gymId));
      await tx.delete(attendanceRecords).where(eq(attendanceRecords.gymId, user.gymId));
      await tx.delete(payments).where(eq(payments.gymId, user.gymId));
      await tx.delete(subscriptions).where(eq(subscriptions.gymId, user.gymId));
      await tx.delete(memberBodyStats).where(eq(memberBodyStats.gymId, user.gymId));
      await tx.delete(enquiries).where(eq(enquiries.gymId, user.gymId));
      await tx.delete(members).where(eq(members.gymId, user.gymId));
      await tx.delete(expenses).where(eq(expenses.gymId, user.gymId));
      await tx.delete(membershipPlans).where(eq(membershipPlans.gymId, user.gymId));
      await tx.delete(trainers).where(eq(trainers.gymId, user.gymId));

      const seed = buildGymSeedRows(user.gymId);
      await tx
        .update(gyms)
        .set({
          name: DEFAULT_GYM_SETTINGS.name,
          tagline: DEFAULT_GYM_SETTINGS.tagline,
          address: DEFAULT_GYM_SETTINGS.address,
          phone: DEFAULT_GYM_SETTINGS.phone,
          gstin: DEFAULT_GYM_SETTINGS.gstin,
          reminderDays: DEFAULT_GYM_SETTINGS.reminderDays,
          whatsappTemplate: DEFAULT_GYM_SETTINGS.whatsappTemplate,
          receiptSeq: seed.receiptSeq,
          memberSeq: seed.memberSeq,
          updatedAt: new Date(),
        })
        .where(eq(gyms.id, user.gymId));

      await tx.insert(trainers).values(seed.trainerRows);
      await tx.insert(membershipPlans).values(seed.planRows);
      await tx.insert(members).values(seed.memberRows);
      await tx.insert(memberBodyStats).values(seed.bodyStatRows);
      await tx.insert(subscriptions).values(seed.subscriptionRows);
      await tx.insert(payments).values(seed.paymentRows);
      await tx.insert(expenses).values(seed.expenseRows);
      await tx.insert(attendanceRecords).values(seed.attendanceRows);
      await tx.insert(enquiries).values(seed.enquiryRows);
      await tx.insert(classes).values(seed.classRows);
      await tx.insert(classSessions).values(seed.sessionRows);
      await tx.insert(classBookings).values(seed.bookingRows);
    });
    return getGymBootstrap(user);
  } catch (error) {
    sanitizeDbError('Failed to reset demo data:', error);
  }
}

export async function updateGymSettings(gymId: string, patch: Partial<GymSettings>) {
  try {
    const [updated] = await db
      .update(gyms)
      .set({
        ...(patch.gymName !== undefined ? { name: patch.gymName } : {}),
        ...(patch.tagline !== undefined ? { tagline: patch.tagline } : {}),
        ...(patch.address !== undefined ? { address: patch.address } : {}),
        ...(patch.phone !== undefined ? { phone: patch.phone } : {}),
        ...(patch.gstin !== undefined ? { gstin: patch.gstin } : {}),
        ...(patch.ownerName !== undefined ? { ownerName: patch.ownerName } : {}),
        ...(patch.reminderDays !== undefined ? { reminderDays: patch.reminderDays } : {}),
        ...(patch.whatsappTemplate !== undefined ? { whatsappTemplate: patch.whatsappTemplate } : {}),
        ...(patch.darkMode !== undefined ? { darkMode: patch.darkMode } : {}),
        updatedAt: new Date(),
      })
      .where(eq(gyms.id, gymId))
      .returning();
    return updated;
  } catch (error) {
    sanitizeDbError('Failed to update settings:', error);
  }
}

export async function createMemberTx(
  gymId: string,
  input: {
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
) {
  try {
    return await db.transaction(async (tx) => {
      const [plan] = await tx
        .select()
        .from(membershipPlans)
        .where(and(eq(membershipPlans.id, input.planId), eq(membershipPlans.gymId, gymId)))
        .limit(1);
      if (!plan) throw new Error('Membership plan not found.');

      const [gymSeq] = await tx
        .update(gyms)
        .set({
          memberSeq: sql`${gyms.memberSeq} + 1`,
          receiptSeq: input.collectInitialFee !== false ? sql`${gyms.receiptSeq} + 1` : gyms.receiptSeq,
        })
        .where(eq(gyms.id, gymId))
        .returning({ memberSeq: gyms.memberSeq, receiptSeq: gyms.receiptSeq });

      const { periodStart, periodEnd } = computeExtendedDueDate(input.joinDate, plan.durationMonths);
      const memberId = `mem-${randomUUID()}`;
      const [member] = await tx
        .insert(members)
        .values({
          id: memberId,
          gymId,
          code: `IP-${gymSeq.memberSeq}`,
          name: input.name.trim(),
          phone: input.phone.trim(),
          email: input.email?.trim() || null,
          gender: input.gender,
          planId: plan.id,
          trainerId: input.trainerId,
          joinDate: input.joinDate,
          nextDueDate: periodEnd,
          status: 'active',
          emergencyContact: input.emergencyContact.trim(),
          notes: input.notes?.trim() ?? '',
          ptAddon: Boolean(input.ptAddon),
          avatarColor: AVATAR_PALETTE[gymSeq.memberSeq % AVATAR_PALETTE.length],
        })
        .returning();

      const [sub] = await tx
        .insert(subscriptions)
        .values({
          id: `sub-${randomUUID()}`,
          gymId,
          memberId: member.id,
          planId: plan.id,
          startDate: periodStart,
          endDate: periodEnd,
          status: 'active',
          includesPt: Boolean(input.ptAddon),
        })
        .returning();

      let payment = null;
      if (input.collectInitialFee !== false) {
        const [ptPlan] = await tx
          .select()
          .from(membershipPlans)
          .where(and(eq(membershipPlans.gymId, gymId), eq(membershipPlans.isAddon, true)))
          .limit(1);
        const ptFee = input.ptAddon && ptPlan ? ptPlan.price : 0;
        const [createdPay] = await tx
          .insert(payments)
          .values({
            id: `pay-${randomUUID()}`,
            gymId,
            receiptNo: generateReceiptNumber(gymSeq.receiptSeq, input.joinDate),
            memberId: member.id,
            subscriptionId: sub.id,
            memberName: member.name,
            planId: plan.id,
            planName: plan.name,
            amount: plan.price,
            discount: 0,
            admissionFee: plan.admissionFee,
            ptAddonFee: ptFee,
            totalPaid: plan.price + plan.admissionFee + ptFee,
            mode: input.paymentMode ?? 'UPI',
            date: input.joinDate,
            periodStart,
            periodEnd,
            note: 'New member admission',
          })
          .returning();
        payment = createdPay;
      }

      return {
        member: {
          ...member,
          email: member.email ?? undefined,
          bodyStats: [],
        },
        subscription: { ...sub, frozenAt: sub.frozenAt ?? undefined, createdAt: sub.createdAt.toISOString() },
        payment: payment ? { ...payment, subscriptionId: payment.subscriptionId ?? undefined, note: payment.note ?? undefined } : null,
      };
    });
  } catch (error) {
    sanitizeDbError('Failed to create member:', error);
  }
}

export async function updateMemberRecord(
  gymId: string,
  id: string,
  patch: Partial<{
    name: string;
    phone: string;
    email: string;
    gender: 'M' | 'F' | 'Other';
    planId: string;
    trainerId: string;
    emergencyContact: string;
    notes: string;
    ptAddon: boolean;
    status: MemberStatus;
    nextDueDate: string;
  }>
) {
  try {
    const [updated] = await db
      .update(members)
      .set({
        ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
        ...(patch.phone !== undefined ? { phone: patch.phone.trim() } : {}),
        ...(patch.email !== undefined ? { email: patch.email.trim() || null } : {}),
        ...(patch.gender !== undefined ? { gender: patch.gender } : {}),
        ...(patch.planId !== undefined ? { planId: patch.planId } : {}),
        ...(patch.trainerId !== undefined ? { trainerId: patch.trainerId } : {}),
        ...(patch.emergencyContact !== undefined ? { emergencyContact: patch.emergencyContact.trim() } : {}),
        ...(patch.notes !== undefined ? { notes: patch.notes.trim() } : {}),
        ...(patch.ptAddon !== undefined ? { ptAddon: patch.ptAddon } : {}),
        ...(patch.status !== undefined ? { status: patch.status } : {}),
        ...(patch.nextDueDate !== undefined ? { nextDueDate: patch.nextDueDate } : {}),
      })
      .where(and(eq(members.id, id), eq(members.gymId, gymId)))
      .returning();
    return updated;
  } catch (error) {
    sanitizeDbError('Failed to update member:', error);
  }
}

export async function toggleFreezeMemberTx(gymId: string, id: string) {
  try {
    return await db.transaction(async (tx) => {
      const [member] = await tx
        .select()
        .from(members)
        .where(and(eq(members.id, id), eq(members.gymId, gymId)))
        .limit(1);
      if (!member) return null;

      const nextStatus: MemberStatus = member.status === 'frozen' ? 'active' : 'frozen';
      const [updated] = await tx
        .update(members)
        .set({ status: nextStatus })
        .where(and(eq(members.id, id), eq(members.gymId, gymId)))
        .returning();

      const [latestSub] = await tx
        .select()
        .from(subscriptions)
        .where(and(eq(subscriptions.memberId, id), eq(subscriptions.gymId, gymId)))
        .orderBy(desc(subscriptions.endDate))
        .limit(1);

      let updatedSub = null;
      if (latestSub) {
        const [sub] = await tx
          .update(subscriptions)
          .set({
            status: nextStatus === 'frozen' ? 'frozen' : 'active',
            frozenAt: nextStatus === 'frozen' ? format(new Date(), 'yyyy-MM-dd') : null,
          })
          .where(eq(subscriptions.id, latestSub.id))
          .returning();
        updatedSub = { ...sub, frozenAt: sub.frozenAt ?? undefined, createdAt: sub.createdAt.toISOString() };
      }
      return { member: updated, subscription: updatedSub };
    });
  } catch (error) {
    sanitizeDbError('Failed to toggle freeze status:', error);
  }
}

export async function addMemberBodyStat(
  gymId: string,
  memberId: string,
  input: { date: string; weightKg: number; bodyFatPct?: number; waistIn?: number }
) {
  try {
    const [stat] = await db
      .insert(memberBodyStats)
      .values({
        id: `bs-${randomUUID()}`,
        gymId,
        memberId,
        date: input.date,
        weightKg: input.weightKg.toFixed(1),
        bodyFatPct: input.bodyFatPct !== undefined ? input.bodyFatPct.toFixed(1) : null,
        waistIn: input.waistIn !== undefined ? input.waistIn.toFixed(1) : null,
      })
      .returning();
    return {
      id: stat.id,
      date: stat.date,
      weightKg: Number(stat.weightKg),
      bodyFatPct: stat.bodyFatPct ? Number(stat.bodyFatPct) : undefined,
      waistIn: stat.waistIn ? Number(stat.waistIn) : undefined,
    };
  } catch (error) {
    sanitizeDbError('Failed to log body stat:', error);
  }
}

export async function collectFeeTx(
  gymId: string,
  input: {
    memberId: string;
    planId: string;
    discount: number;
    admissionFee: number;
    ptAddonFee: number;
    mode: PaymentMode;
    date: string;
    note?: string;
  }
) {
  try {
    return await db.transaction(async (tx) => {
      const [member] = await tx
        .select()
        .from(members)
        .where(and(eq(members.id, input.memberId), eq(members.gymId, gymId)))
        .limit(1);
      if (!member) throw new Error('Member not found.');

      const [plan] = await tx
        .select()
        .from(membershipPlans)
        .where(and(eq(membershipPlans.id, input.planId), eq(membershipPlans.gymId, gymId)))
        .limit(1);
      if (!plan) throw new Error('Membership plan not found.');

      const { periodStart, periodEnd } = computeExtendedDueDate(
        member.nextDueDate,
        plan.durationMonths
      );
      const [gymSeq] = await tx
        .update(gyms)
        .set({ receiptSeq: sql`${gyms.receiptSeq} + 1` })
        .where(eq(gyms.id, gymId))
        .returning({ receiptSeq: gyms.receiptSeq });

      // Mark previous active subscription superseded
      await tx
        .update(subscriptions)
        .set({ status: 'superseded' })
        .where(
          and(
            eq(subscriptions.memberId, member.id),
            eq(subscriptions.gymId, gymId),
            eq(subscriptions.status, 'active')
          )
        );

      const [sub] = await tx
        .insert(subscriptions)
        .values({
          id: `sub-${randomUUID()}`,
          gymId,
          memberId: member.id,
          planId: plan.id,
          startDate: periodStart,
          endDate: periodEnd,
          status: 'active',
          includesPt: input.ptAddonFee > 0 || member.ptAddon,
        })
        .returning();

      const totalPaid = Math.max(0, plan.price + input.admissionFee + input.ptAddonFee - input.discount);
      const [payment] = await tx
        .insert(payments)
        .values({
          id: `pay-${randomUUID()}`,
          gymId,
          receiptNo: generateReceiptNumber(gymSeq.receiptSeq, input.date),
          memberId: member.id,
          subscriptionId: sub.id,
          memberName: member.name,
          planId: plan.id,
          planName: plan.name,
          amount: plan.price,
          discount: input.discount,
          admissionFee: input.admissionFee,
          ptAddonFee: input.ptAddonFee,
          totalPaid,
          mode: input.mode,
          date: input.date,
          periodStart,
          periodEnd,
          note: input.note?.trim() || 'Membership fee collected',
        })
        .returning();

      const [updatedMember] = await tx
        .update(members)
        .set({
          planId: plan.id,
          nextDueDate: periodEnd,
          status: 'active',
          ptAddon: input.ptAddonFee > 0 ? true : member.ptAddon,
        })
        .where(and(eq(members.id, member.id), eq(members.gymId, gymId)))
        .returning();

      return {
        payment: { ...payment, subscriptionId: payment.subscriptionId ?? undefined, note: payment.note ?? undefined },
        subscription: { ...sub, frozenAt: sub.frozenAt ?? undefined, createdAt: sub.createdAt.toISOString() },
        member: updatedMember,
      };
    });
  } catch (error) {
    sanitizeDbError('Failed to collect fee:', error);
  }
}

export async function createExpense(
  gymId: string,
  input: {
    title: string;
    category: ExpenseCategory;
    amount: number;
    date: string;
    mode: PaymentMode;
    note: string;
    recurring: boolean;
  }
) {
  try {
    const [created] = await db
      .insert(expenses)
      .values({
        id: `exp-${randomUUID()}`,
        gymId,
        ...input,
      })
      .returning();
    return created;
  } catch (error) {
    sanitizeDbError('Failed to create expense:', error);
  }
}

export async function deleteExpenseRecord(gymId: string, id: string) {
  try {
    await db.delete(expenses).where(and(eq(expenses.id, id), eq(expenses.gymId, gymId)));
  } catch (error) {
    sanitizeDbError('Failed to delete expense:', error);
  }
}

export async function checkInMemberRecord(gymId: string, memberId: string, date?: string) {
  try {
    const now = new Date();
    const targetDate = date ?? format(now, 'yyyy-MM-dd');
    const existing = await db
      .select()
      .from(attendanceRecords)
      .where(
        and(
          eq(attendanceRecords.gymId, gymId),
          eq(attendanceRecords.memberId, memberId),
          eq(attendanceRecords.date, targetDate)
        )
      )
      .limit(1);
    if (existing[0]) {
      return {
        created: false,
        record: {
          id: existing[0].id,
          memberId: existing[0].memberId,
          date: existing[0].date,
          checkInTime: existing[0].checkInTime,
        },
      };
    }

    const [created] = await db
      .insert(attendanceRecords)
      .values({
        id: `att-${randomUUID()}`,
        gymId,
        memberId,
        date: targetDate,
        checkInTime: format(now, 'HH:mm'),
      })
      .onConflictDoNothing()
      .returning();

    if (!created) {
      const [refetched] = await db
        .select()
        .from(attendanceRecords)
        .where(
          and(
            eq(attendanceRecords.gymId, gymId),
            eq(attendanceRecords.memberId, memberId),
            eq(attendanceRecords.date, targetDate)
          )
        )
        .limit(1);
      return {
        created: false,
        record: {
          id: refetched.id,
          memberId: refetched.memberId,
          date: refetched.date,
          checkInTime: refetched.checkInTime,
        },
      };
    }

    return {
      created: true,
      record: {
        id: created.id,
        memberId: created.memberId,
        date: created.date,
        checkInTime: created.checkInTime,
      },
    };
  } catch (error) {
    sanitizeDbError('Failed to check in member:', error);
  }
}

export async function createPlan(
  gymId: string,
  input: {
    name: string;
    durationMonths: number;
    price: number;
    admissionFee: number;
    isAddon?: boolean;
    description: string;
    active: boolean;
  }
) {
  try {
    const [created] = await db
      .insert(membershipPlans)
      .values({
        id: `plan-${randomUUID()}`,
        gymId,
        name: input.name.trim(),
        durationMonths: input.durationMonths,
        price: input.price,
        admissionFee: input.admissionFee,
        isAddon: Boolean(input.isAddon),
        description: input.description.trim(),
        active: input.active,
      })
      .returning();
    return created;
  } catch (error) {
    sanitizeDbError('Failed to create plan:', error);
  }
}

export async function updatePlanRecord(
  gymId: string,
  id: string,
  patch: Partial<{
    name: string;
    durationMonths: number;
    price: number;
    admissionFee: number;
    isAddon: boolean;
    description: string;
    active: boolean;
  }>
) {
  try {
    const [updated] = await db
      .update(membershipPlans)
      .set(patch)
      .where(and(eq(membershipPlans.id, id), eq(membershipPlans.gymId, gymId)))
      .returning();
    return updated;
  } catch (error) {
    sanitizeDbError('Failed to update plan:', error);
  }
}

export async function archiveOrDeletePlan(gymId: string, id: string) {
  try {
    const [memRef, payRef, subRef] = await Promise.all([
      db.select({ id: members.id }).from(members).where(and(eq(members.planId, id), eq(members.gymId, gymId))).limit(1),
      db.select({ id: payments.id }).from(payments).where(and(eq(payments.planId, id), eq(payments.gymId, gymId))).limit(1),
      db.select({ id: subscriptions.id }).from(subscriptions).where(and(eq(subscriptions.planId, id), eq(subscriptions.gymId, gymId))).limit(1),
    ]);
    if (memRef.length > 0 || payRef.length > 0 || subRef.length > 0) {
      await db
        .update(membershipPlans)
        .set({ active: false })
        .where(and(eq(membershipPlans.id, id), eq(membershipPlans.gymId, gymId)));
      return { archived: true };
    }
    await db
      .delete(membershipPlans)
      .where(and(eq(membershipPlans.id, id), eq(membershipPlans.gymId, gymId)));
    return { archived: false };
  } catch (error) {
    sanitizeDbError('Failed to remove plan:', error);
  }
}

export async function createEnquiry(
  gymId: string,
  input: {
    name: string;
    phone: string;
    source: LeadSource;
    interestedPlanId: string;
    stage: LeadStage;
    notes: string;
    followUpDate: string;
  }
) {
  try {
    const [created] = await db
      .insert(enquiries)
      .values({
        id: `enq-${randomUUID()}`,
        gymId,
        name: input.name.trim(),
        phone: input.phone.trim(),
        source: input.source,
        interestedPlanId: input.interestedPlanId,
        stage: input.stage,
        notes: input.notes.trim(),
        createdAt: format(new Date(), 'yyyy-MM-dd'),
        followUpDate: input.followUpDate,
      })
      .returning();
    return { ...created, convertedMemberId: created.convertedMemberId ?? undefined };
  } catch (error) {
    sanitizeDbError('Failed to create enquiry:', error);
  }
}

export async function updateEnquiryStageRecord(gymId: string, id: string, stage: LeadStage) {
  try {
    const [updated] = await db
      .update(enquiries)
      .set({ stage })
      .where(and(eq(enquiries.id, id), eq(enquiries.gymId, gymId)))
      .returning();
    return updated ? { ...updated, convertedMemberId: updated.convertedMemberId ?? undefined } : null;
  } catch (error) {
    sanitizeDbError('Failed to update enquiry stage:', error);
  }
}

export async function convertEnquiryToMemberTx(
  gymId: string,
  enquiryId: string,
  trainerId: string,
  mode: PaymentMode
) {
  try {
    return await db.transaction(async (tx) => {
      const [enquiry] = await tx
        .select()
        .from(enquiries)
        .where(and(eq(enquiries.id, enquiryId), eq(enquiries.gymId, gymId)))
        .limit(1);
      if (!enquiry) return null;

      const [plan] = await tx
        .select()
        .from(membershipPlans)
        .where(and(eq(membershipPlans.id, enquiry.interestedPlanId), eq(membershipPlans.gymId, gymId)))
        .limit(1);
      if (!plan) throw new Error('Interested plan not found.');

      const todayStr = format(new Date(), 'yyyy-MM-dd');
      const { periodStart, periodEnd } = computeExtendedDueDate(todayStr, plan.durationMonths);
      const [gymSeq] = await tx
        .update(gyms)
        .set({
          memberSeq: sql`${gyms.memberSeq} + 1`,
          receiptSeq: sql`${gyms.receiptSeq} + 1`,
        })
        .where(eq(gyms.id, gymId))
        .returning({ memberSeq: gyms.memberSeq, receiptSeq: gyms.receiptSeq });

      const [member] = await tx
        .insert(members)
        .values({
          id: `mem-${randomUUID()}`,
          gymId,
          code: `IP-${gymSeq.memberSeq}`,
          name: enquiry.name,
          phone: enquiry.phone,
          gender: 'M',
          planId: plan.id,
          trainerId,
          joinDate: todayStr,
          nextDueDate: periodEnd,
          status: 'active',
          emergencyContact: enquiry.phone,
          notes: `Converted from ${enquiry.source} enquiry. ${enquiry.notes}`.trim(),
          ptAddon: false,
          avatarColor: AVATAR_PALETTE[gymSeq.memberSeq % AVATAR_PALETTE.length],
        })
        .returning();

      const [sub] = await tx
        .insert(subscriptions)
        .values({
          id: `sub-${randomUUID()}`,
          gymId,
          memberId: member.id,
          planId: plan.id,
          startDate: periodStart,
          endDate: periodEnd,
          status: 'active',
          includesPt: false,
        })
        .returning();

      const [payment] = await tx
        .insert(payments)
        .values({
          id: `pay-${randomUUID()}`,
          gymId,
          receiptNo: generateReceiptNumber(gymSeq.receiptSeq, todayStr),
          memberId: member.id,
          subscriptionId: sub.id,
          memberName: member.name,
          planId: plan.id,
          planName: plan.name,
          amount: plan.price,
          discount: 0,
          admissionFee: plan.admissionFee,
          ptAddonFee: 0,
          totalPaid: plan.price + plan.admissionFee,
          mode,
          date: todayStr,
          periodStart,
          periodEnd,
          note: 'Converted from enquiry / trial',
        })
        .returning();

      const [updatedEnquiry] = await tx
        .update(enquiries)
        .set({ stage: 'joined', convertedMemberId: member.id })
        .where(and(eq(enquiries.id, enquiry.id), eq(enquiries.gymId, gymId)))
        .returning();

      return {
        member: { ...member, email: member.email ?? undefined, bodyStats: [] },
        subscription: { ...sub, frozenAt: sub.frozenAt ?? undefined, createdAt: sub.createdAt.toISOString() },
        payment: { ...payment, subscriptionId: payment.subscriptionId ?? undefined, note: payment.note ?? undefined },
        enquiry: { ...updatedEnquiry, convertedMemberId: updatedEnquiry.convertedMemberId ?? undefined },
      };
    });
  } catch (error) {
    sanitizeDbError('Failed to convert enquiry:', error);
  }
}

// --- Classes & Trial Bookings ---

export async function createClassTemplate(
  gymId: string,
  input: {
    trainerId: string;
    title: string;
    category: string;
    description: string;
    durationMinutes: number;
    capacity: number;
    room: string;
  }
) {
  try {
    const [created] = await db
      .insert(classes)
      .values({
        id: `cls-${randomUUID()}`,
        gymId,
        trainerId: input.trainerId,
        title: input.title.trim(),
        category: input.category.trim(),
        description: input.description.trim(),
        durationMinutes: input.durationMinutes,
        capacity: input.capacity,
        room: input.room.trim(),
        active: true,
      })
      .returning();
    return created;
  } catch (error) {
    sanitizeDbError('Failed to create class:', error);
  }
}

export async function updateClassTemplate(
  gymId: string,
  id: string,
  patch: Partial<{
    trainerId: string;
    title: string;
    category: string;
    description: string;
    durationMinutes: number;
    capacity: number;
    room: string;
    active: boolean;
  }>
) {
  try {
    const [updated] = await db
      .update(classes)
      .set(patch)
      .where(and(eq(classes.id, id), eq(classes.gymId, gymId)))
      .returning();
    return updated;
  } catch (error) {
    sanitizeDbError('Failed to update class:', error);
  }
}

export async function createClassSession(
  gymId: string,
  input: {
    classId: string;
    trainerId: string;
    sessionDate: string;
    startTime: string;
    endTime: string;
    capacity: number;
    room: string;
  }
) {
  try {
    const [created] = await db
      .insert(classSessions)
      .values({
        id: `ses-${randomUUID()}`,
        gymId,
        classId: input.classId,
        trainerId: input.trainerId,
        sessionDate: input.sessionDate,
        startTime: input.startTime,
        endTime: input.endTime,
        capacity: input.capacity,
        room: input.room.trim(),
        status: 'scheduled',
      })
      .returning();
    return created;
  } catch (error) {
    sanitizeDbError('Failed to create class session:', error);
  }
}

export async function updateClassSessionStatus(
  gymId: string,
  id: string,
  status: SessionStatus
) {
  try {
    const [updated] = await db
      .update(classSessions)
      .set({ status })
      .where(and(eq(classSessions.id, id), eq(classSessions.gymId, gymId)))
      .returning();
    return updated;
  } catch (error) {
    sanitizeDbError('Failed to update session status:', error);
  }
}

export async function createClassBookingTx(
  gymId: string,
  input: {
    sessionId: string;
    bookingType: BookingType;
    memberId?: string;
    enquiryId?: string;
    guestName?: string;
    guestPhone?: string;
    notes?: string;
  }
) {
  try {
    return await db.transaction(async (tx) => {
      const [session] = await tx
        .select()
        .from(classSessions)
        .where(and(eq(classSessions.id, input.sessionId), eq(classSessions.gymId, gymId)))
        .limit(1);
      if (!session) throw new Error('Class session not found.');
      if (session.status === 'cancelled') throw new Error('Cannot book a cancelled session.');

      // Duplicate check for active member booking
      if (input.bookingType === 'member' && input.memberId) {
        const existing = await tx
          .select()
          .from(classBookings)
          .where(
            and(
              eq(classBookings.sessionId, input.sessionId),
              eq(classBookings.memberId, input.memberId),
              ne(classBookings.status, 'cancelled')
            )
          )
          .limit(1);
        if (existing.length > 0) {
          throw new Error('This member is already booked for this session.');
        }
      }

      const activeBookings = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(classBookings)
        .where(
          and(
            eq(classBookings.sessionId, input.sessionId),
            eq(classBookings.gymId, gymId),
            sql`${classBookings.status} IN ('booked', 'attended')`
          )
        );

      const confirmedCount = activeBookings[0]?.count ?? 0;
      const initialStatus: BookingStatus = confirmedCount >= session.capacity ? 'waitlisted' : 'booked';

      let resolvedGuestName = input.guestName?.trim() || null;
      let resolvedGuestPhone = input.guestPhone?.trim() || null;
      let updatedEnquiry = null;

      if (input.bookingType === 'trial' && input.enquiryId) {
        const [enq] = await tx
          .select()
          .from(enquiries)
          .where(and(eq(enquiries.id, input.enquiryId), eq(enquiries.gymId, gymId)))
          .limit(1);
        if (enq) {
          resolvedGuestName = resolvedGuestName || enq.name;
          resolvedGuestPhone = resolvedGuestPhone || enq.phone;
          if (enq.stage === 'new' || enq.stage === 'contacted') {
            const [moved] = await tx
              .update(enquiries)
              .set({ stage: 'trial' })
              .where(eq(enquiries.id, enq.id))
              .returning();
            updatedEnquiry = { ...moved, convertedMemberId: moved.convertedMemberId ?? undefined };
          }
        }
      }

      const [created] = await tx
        .insert(classBookings)
        .values({
          id: `bk-${randomUUID()}`,
          gymId,
          sessionId: input.sessionId,
          bookingType: input.bookingType,
          memberId: input.bookingType === 'member' ? input.memberId ?? null : null,
          enquiryId: input.bookingType === 'trial' ? input.enquiryId ?? null : null,
          guestName: input.bookingType === 'trial' ? resolvedGuestName : null,
          guestPhone: input.bookingType === 'trial' ? resolvedGuestPhone : null,
          status: initialStatus,
          notes: input.notes?.trim() ?? '',
        })
        .returning();

      return {
        booking: {
          id: created.id,
          sessionId: created.sessionId,
          bookingType: created.bookingType as BookingType,
          memberId: created.memberId ?? undefined,
          enquiryId: created.enquiryId ?? undefined,
          guestName: created.guestName ?? undefined,
          guestPhone: created.guestPhone ?? undefined,
          status: created.status as BookingStatus,
          notes: created.notes,
          bookedAt: created.bookedAt.toISOString(),
          cancelledAt: created.cancelledAt ? created.cancelledAt.toISOString() : undefined,
        },
        updatedEnquiry,
        waitlisted: initialStatus === 'waitlisted',
      };
    });
  } catch (error) {
    if (error instanceof Error && (error.message.includes('already booked') || error.message.includes('cancelled') || error.message.includes('not found'))) {
      throw error;
    }
    sanitizeDbError('Failed to create class booking:', error);
  }
}

export async function updateClassBookingStatusTx(
  gymId: string,
  bookingId: string,
  status: BookingStatus
) {
  try {
    return await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(classBookings)
        .where(and(eq(classBookings.id, bookingId), eq(classBookings.gymId, gymId)))
        .limit(1);
      if (!existing) throw new Error('Booking not found.');

      const [updated] = await tx
        .update(classBookings)
        .set({
          status,
          cancelledAt: status === 'cancelled' ? new Date() : null,
        })
        .where(and(eq(classBookings.id, bookingId), eq(classBookings.gymId, gymId)))
        .returning();

      // Auto-promote oldest waitlisted booking when a confirmed spot opens up
      let promoted = null;
      if (status === 'cancelled' && existing.status === 'booked') {
        const [nextWaitlisted] = await tx
          .select()
          .from(classBookings)
          .where(
            and(
              eq(classBookings.sessionId, existing.sessionId),
              eq(classBookings.gymId, gymId),
              eq(classBookings.status, 'waitlisted')
            )
          )
          .orderBy(asc(classBookings.bookedAt))
          .limit(1);

        if (nextWaitlisted) {
          const [p] = await tx
            .update(classBookings)
            .set({ status: 'booked' })
            .where(eq(classBookings.id, nextWaitlisted.id))
            .returning();
          promoted = {
            id: p.id,
            sessionId: p.sessionId,
            bookingType: p.bookingType as BookingType,
            memberId: p.memberId ?? undefined,
            enquiryId: p.enquiryId ?? undefined,
            guestName: p.guestName ?? undefined,
            guestPhone: p.guestPhone ?? undefined,
            status: p.status as BookingStatus,
            notes: p.notes,
            bookedAt: p.bookedAt.toISOString(),
            cancelledAt: p.cancelledAt ? p.cancelledAt.toISOString() : undefined,
          };
        }
      }

      // If member attended class, also record daily floor check-in
      let attendanceCreated = null;
      if (status === 'attended' && existing.memberId) {
        const [session] = await tx
          .select()
          .from(classSessions)
          .where(eq(classSessions.id, existing.sessionId))
          .limit(1);
        const attDate = session?.sessionDate ?? format(new Date(), 'yyyy-MM-dd');
        const [att] = await tx
          .insert(attendanceRecords)
          .values({
            id: `att-${randomUUID()}`,
            gymId,
            memberId: existing.memberId,
            date: attDate,
            checkInTime: session?.startTime ?? format(new Date(), 'HH:mm'),
          })
          .onConflictDoNothing()
          .returning();
        if (att) {
          attendanceCreated = {
            id: att.id,
            memberId: att.memberId,
            date: att.date,
            checkInTime: att.checkInTime,
          };
        }
      }

      return {
        booking: {
          id: updated.id,
          sessionId: updated.sessionId,
          bookingType: updated.bookingType as BookingType,
          memberId: updated.memberId ?? undefined,
          enquiryId: updated.enquiryId ?? undefined,
          guestName: updated.guestName ?? undefined,
          guestPhone: updated.guestPhone ?? undefined,
          status: updated.status as BookingStatus,
          notes: updated.notes,
          bookedAt: updated.bookedAt.toISOString(),
          cancelledAt: updated.cancelledAt ? updated.cancelledAt.toISOString() : undefined,
        },
        promoted,
        attendanceCreated,
      };
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('not found')) throw error;
    sanitizeDbError('Failed to update booking status:', error);
  }
}
