import 'dotenv/config';
import express, { type Response } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  addMemberBodyStat,
  archiveOrDeletePlan,
  checkInMemberRecord,
  collectFeeTx,
  convertEnquiryToMemberTx,
  createClassBookingTx,
  createClassSession,
  createClassTemplate,
  createEnquiry,
  createExpense,
  createMemberTx,
  createPlan,
  deleteExpenseRecord,
  getGymBootstrap,
  getOrCreateUserAndGym,
  resetGymDemoData,
  toggleFreezeMemberTx,
  updateClassBookingStatusTx,
  updateClassSessionStatus,
  updateClassTemplate,
  updateEnquiryStageRecord,
  updateGymSettings,
  updateMemberRecord,
  updatePlanRecord,
} from './src/db/gymService.ts';

const PORT = Number(process.env['PORT'] || 3000);
const isProduction = process.env['NODE_ENV'] === 'production';

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format');
const timeSchema = z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:mm time format');
const paymentModeSchema = z.enum(['UPI', 'Cash', 'Card']);
const expenseCategorySchema = z.enum([
  'Rent',
  'Electricity',
  'Salaries',
  'Equipment',
  'Maintenance',
  'Supplements',
  'Marketing',
  'Other',
]);
const leadSourceSchema = z.enum(['Walk-in', 'Instagram', 'Referral', 'Google']);
const leadStageSchema = z.enum(['new', 'contacted', 'trial', 'joined', 'lost']);
const bookingTypeSchema = z.enum(['member', 'trial']);
const bookingStatusSchema = z.enum(['booked', 'waitlisted', 'attended', 'cancelled', 'no_show']);
const sessionStatusSchema = z.enum(['scheduled', 'completed', 'cancelled']);

async function resolveAuthUser(req: AuthRequest) {
  const uid = req.user!.uid;
  const email = req.user!.email ?? '';
  const name = typeof req.user!.name === 'string' ? req.user!.name : undefined;
  return getOrCreateUserAndGym(uid, email, name);
}

function handleError(res: Response, error: unknown, fallbackMessage: string) {
  console.error(fallbackMessage, error);
  if (error instanceof z.ZodError) {
    res.status(400).json({ error: error.issues[0]?.message ?? 'Invalid request input' });
    return;
  }
  const message = error instanceof Error ? error.message : fallbackMessage;
  const isClientError =
    message.includes('not found') ||
    message.includes('already booked') ||
    message.includes('cancelled');
  res.status(isClientError ? 400 : 500).json({ error: message });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Health check (no DB probe, no auth needed)
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Bootstrap full gym workspace for signed-in user
  app.get('/api/bootstrap', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await resolveAuthUser(req);
      const payload = await getGymBootstrap(user);
      res.json(payload);
    } catch (error) {
      handleError(res, error, 'Failed to load gym data');
    }
  });

  app.post('/api/reset-demo', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await resolveAuthUser(req);
      const payload = await resetGymDemoData(user);
      res.json(payload);
    } catch (error) {
      handleError(res, error, 'Failed to reset demo data');
    }
  });

  // Settings
  app.patch('/api/settings', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await resolveAuthUser(req);
      const patch = z
        .object({
          gymName: z.string().min(1).max(120).optional(),
          tagline: z.string().max(160).optional(),
          address: z.string().max(300).optional(),
          phone: z.string().max(30).optional(),
          gstin: z.string().max(30).optional(),
          ownerName: z.string().min(1).max(100).optional(),
          reminderDays: z.number().int().min(1).max(60).optional(),
          whatsappTemplate: z.string().min(1).max(500).optional(),
          darkMode: z.boolean().optional(),
        })
        .parse(req.body);
      const updated = await updateGymSettings(user.gymId, patch);
      res.json({
        settings: {
          gymName: updated.name,
          tagline: updated.tagline,
          address: updated.address,
          phone: updated.phone,
          gstin: updated.gstin,
          ownerName: updated.ownerName,
          reminderDays: updated.reminderDays,
          whatsappTemplate: updated.whatsappTemplate,
          darkMode: updated.darkMode,
        },
      });
    } catch (error) {
      handleError(res, error, 'Failed to update settings');
    }
  });

  // Members
  app.post('/api/members', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await resolveAuthUser(req);
      const input = z
        .object({
          name: z.string().min(1).max(120),
          phone: z.string().min(6).max(20),
          email: z.string().email().optional().or(z.literal('')),
          gender: z.enum(['M', 'F', 'Other']),
          planId: z.string().min(1),
          trainerId: z.string().min(1),
          joinDate: dateSchema,
          emergencyContact: z.string().min(6).max(20),
          notes: z.string().max(500).optional(),
          ptAddon: z.boolean().optional(),
          collectInitialFee: z.boolean().optional(),
          paymentMode: paymentModeSchema.optional(),
        })
        .parse(req.body);
      const result = await createMemberTx(user.gymId, {
        ...input,
        email: input.email || undefined,
      });
      res.status(201).json(result);
    } catch (error) {
      handleError(res, error, 'Failed to add member');
    }
  });

  app.patch('/api/members/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await resolveAuthUser(req);
      const patch = z
        .object({
          name: z.string().min(1).max(120).optional(),
          phone: z.string().min(6).max(20).optional(),
          email: z.string().email().optional().or(z.literal('')),
          gender: z.enum(['M', 'F', 'Other']).optional(),
          planId: z.string().min(1).optional(),
          trainerId: z.string().min(1).optional(),
          emergencyContact: z.string().min(6).max(20).optional(),
          notes: z.string().max(500).optional(),
          ptAddon: z.boolean().optional(),
          status: z.enum(['active', 'expiring', 'expired', 'frozen']).optional(),
          nextDueDate: dateSchema.optional(),
        })
        .parse(req.body);
      const updated = await updateMemberRecord(user.gymId, String(req.params.id), patch);
      if (!updated) {
        res.status(404).json({ error: 'Member not found' });
        return;
      }
      res.json({ member: { ...updated, email: updated.email ?? undefined } });
    } catch (error) {
      handleError(res, error, 'Failed to update member');
    }
  });

  app.post('/api/members/:id/toggle-freeze', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await resolveAuthUser(req);
      const result = await toggleFreezeMemberTx(user.gymId, String(req.params.id));
      if (!result) {
        res.status(404).json({ error: 'Member not found' });
        return;
      }
      res.json(result);
    } catch (error) {
      handleError(res, error, 'Failed to toggle freeze status');
    }
  });

  app.post('/api/members/:id/body-stats', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await resolveAuthUser(req);
      const input = z
        .object({
          date: dateSchema,
          weightKg: z.number().positive().max(400),
          bodyFatPct: z.number().min(0).max(75).optional(),
          waistIn: z.number().positive().max(100).optional(),
        })
        .parse(req.body);
      const stat = await addMemberBodyStat(user.gymId, String(req.params.id), input);
      res.status(201).json({ stat });
    } catch (error) {
      handleError(res, error, 'Failed to log body stat');
    }
  });

  // Payments / Fee Collection
  app.post('/api/payments/collect', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await resolveAuthUser(req);
      const input = z
        .object({
          memberId: z.string().min(1),
          planId: z.string().min(1),
          discount: z.number().int().min(0).max(100000),
          admissionFee: z.number().int().min(0).max(100000),
          ptAddonFee: z.number().int().min(0).max(100000),
          mode: paymentModeSchema,
          date: dateSchema,
          note: z.string().max(300).optional(),
        })
        .parse(req.body);
      const result = await collectFeeTx(user.gymId, input);
      res.status(201).json(result);
    } catch (error) {
      handleError(res, error, 'Failed to collect fee');
    }
  });

  // Expenses
  app.post('/api/expenses', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await resolveAuthUser(req);
      const input = z
        .object({
          title: z.string().min(1).max(140),
          category: expenseCategorySchema,
          amount: z.number().int().positive().max(10000000),
          date: dateSchema,
          mode: paymentModeSchema,
          note: z.string().max(400).default(''),
          recurring: z.boolean().default(false),
        })
        .parse(req.body);
      const expense = await createExpense(user.gymId, input);
      res.status(201).json({ expense });
    } catch (error) {
      handleError(res, error, 'Failed to add expense');
    }
  });

  app.delete('/api/expenses/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await resolveAuthUser(req);
      await deleteExpenseRecord(user.gymId, String(req.params.id));
      res.json({ ok: true });
    } catch (error) {
      handleError(res, error, 'Failed to delete expense');
    }
  });

  // Attendance
  app.post('/api/attendance/check-in', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await resolveAuthUser(req);
      const input = z
        .object({
          memberId: z.string().min(1),
          date: dateSchema.optional(),
        })
        .parse(req.body);
      const result = await checkInMemberRecord(user.gymId, input.memberId, input.date);
      res.status(result.created ? 201 : 200).json(result);
    } catch (error) {
      handleError(res, error, 'Failed to check in member');
    }
  });

  // Membership Plans
  app.post('/api/plans', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await resolveAuthUser(req);
      const input = z
        .object({
          name: z.string().min(1).max(80),
          durationMonths: z.number().int().min(1).max(60),
          price: z.number().int().min(0).max(500000),
          admissionFee: z.number().int().min(0).max(100000),
          isAddon: z.boolean().optional(),
          description: z.string().max(300).default(''),
          active: z.boolean().default(true),
        })
        .parse(req.body);
      const plan = await createPlan(user.gymId, input);
      res.status(201).json({ plan });
    } catch (error) {
      handleError(res, error, 'Failed to add plan');
    }
  });

  app.patch('/api/plans/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await resolveAuthUser(req);
      const patch = z
        .object({
          name: z.string().min(1).max(80).optional(),
          durationMonths: z.number().int().min(1).max(60).optional(),
          price: z.number().int().min(0).max(500000).optional(),
          admissionFee: z.number().int().min(0).max(100000).optional(),
          isAddon: z.boolean().optional(),
          description: z.string().max(300).optional(),
          active: z.boolean().optional(),
        })
        .parse(req.body);
      const plan = await updatePlanRecord(user.gymId, String(req.params.id), patch);
      if (!plan) {
        res.status(404).json({ error: 'Plan not found' });
        return;
      }
      res.json({ plan });
    } catch (error) {
      handleError(res, error, 'Failed to update plan');
    }
  });

  app.delete('/api/plans/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await resolveAuthUser(req);
      const result = await archiveOrDeletePlan(user.gymId, String(req.params.id));
      res.json(result);
    } catch (error) {
      handleError(res, error, 'Failed to remove plan');
    }
  });

  // Enquiries
  app.post('/api/enquiries', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await resolveAuthUser(req);
      const input = z
        .object({
          name: z.string().min(1).max(120),
          phone: z.string().min(6).max(20),
          source: leadSourceSchema,
          interestedPlanId: z.string().min(1),
          stage: leadStageSchema.default('new'),
          notes: z.string().max(500).default(''),
          followUpDate: dateSchema,
        })
        .parse(req.body);
      const enquiry = await createEnquiry(user.gymId, input);
      res.status(201).json({ enquiry });
    } catch (error) {
      handleError(res, error, 'Failed to add enquiry');
    }
  });

  app.patch('/api/enquiries/:id/stage', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await resolveAuthUser(req);
      const { stage } = z.object({ stage: leadStageSchema }).parse(req.body);
      const enquiry = await updateEnquiryStageRecord(user.gymId, String(req.params.id), stage);
      if (!enquiry) {
        res.status(404).json({ error: 'Enquiry not found' });
        return;
      }
      res.json({ enquiry });
    } catch (error) {
      handleError(res, error, 'Failed to update enquiry stage');
    }
  });

  app.post('/api/enquiries/:id/convert', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await resolveAuthUser(req);
      const input = z
        .object({
          trainerId: z.string().min(1),
          mode: paymentModeSchema,
        })
        .parse(req.body);
      const result = await convertEnquiryToMemberTx(
        user.gymId,
        String(req.params.id),
        input.trainerId,
        input.mode
      );
      if (!result) {
        res.status(404).json({ error: 'Enquiry not found' });
        return;
      }
      res.status(201).json(result);
    } catch (error) {
      handleError(res, error, 'Failed to convert enquiry');
    }
  });

  // --- Classes & Trial Bookings ---
  app.post('/api/classes', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await resolveAuthUser(req);
      const input = z
        .object({
          trainerId: z.string().min(1),
          title: z.string().min(1).max(100),
          category: z.string().min(1).max(50),
          description: z.string().max(400).default(''),
          durationMinutes: z.number().int().min(15).max(240),
          capacity: z.number().int().min(1).max(200),
          room: z.string().min(1).max(80),
        })
        .parse(req.body);
      const gymClass = await createClassTemplate(user.gymId, input);
      res.status(201).json({ gymClass });
    } catch (error) {
      handleError(res, error, 'Failed to create class');
    }
  });

  app.patch('/api/classes/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await resolveAuthUser(req);
      const patch = z
        .object({
          trainerId: z.string().min(1).optional(),
          title: z.string().min(1).max(100).optional(),
          category: z.string().min(1).max(50).optional(),
          description: z.string().max(400).optional(),
          durationMinutes: z.number().int().min(15).max(240).optional(),
          capacity: z.number().int().min(1).max(200).optional(),
          room: z.string().min(1).max(80).optional(),
          active: z.boolean().optional(),
        })
        .parse(req.body);
      const gymClass = await updateClassTemplate(user.gymId, String(req.params.id), patch);
      if (!gymClass) {
        res.status(404).json({ error: 'Class not found' });
        return;
      }
      res.json({ gymClass });
    } catch (error) {
      handleError(res, error, 'Failed to update class');
    }
  });

  app.post('/api/class-sessions', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await resolveAuthUser(req);
      const input = z
        .object({
          classId: z.string().min(1),
          trainerId: z.string().min(1),
          sessionDate: dateSchema,
          startTime: timeSchema,
          endTime: timeSchema,
          capacity: z.number().int().min(1).max(200),
          room: z.string().min(1).max(80),
        })
        .parse(req.body);
      const session = await createClassSession(user.gymId, input);
      res.status(201).json({ session });
    } catch (error) {
      handleError(res, error, 'Failed to schedule session');
    }
  });

  app.patch('/api/class-sessions/:id/status', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await resolveAuthUser(req);
      const { status } = z.object({ status: sessionStatusSchema }).parse(req.body);
      const session = await updateClassSessionStatus(user.gymId, String(req.params.id), status);
      if (!session) {
        res.status(404).json({ error: 'Session not found' });
        return;
      }
      res.json({ session });
    } catch (error) {
      handleError(res, error, 'Failed to update session status');
    }
  });

  app.post('/api/class-bookings', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await resolveAuthUser(req);
      const input = z
        .object({
          sessionId: z.string().min(1),
          bookingType: bookingTypeSchema,
          memberId: z.string().min(1).optional(),
          enquiryId: z.string().min(1).optional(),
          guestName: z.string().min(1).max(120).optional(),
          guestPhone: z.string().min(6).max(20).optional(),
          notes: z.string().max(400).optional(),
        })
        .refine(
          (val) =>
            val.bookingType === 'member'
              ? Boolean(val.memberId)
              : Boolean(val.enquiryId || (val.guestName && val.guestPhone)),
          { message: 'Select a member, an enquiry, or enter guest name and phone.' }
        )
        .parse(req.body);

      const result = await createClassBookingTx(user.gymId, input);
      res.status(201).json(result);
    } catch (error) {
      handleError(res, error, 'Failed to book class');
    }
  });

  app.patch('/api/class-bookings/:id/status', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await resolveAuthUser(req);
      const { status } = z.object({ status: bookingStatusSchema }).parse(req.body);
      const result = await updateClassBookingStatusTx(user.gymId, String(req.params.id), status);
      res.json(result);
    } catch (error) {
      handleError(res, error, 'Failed to update booking');
    }
  });

  // Frontend middleware (Vite in dev, static dist in prod)
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found' });
        return;
      }
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Body language Gym server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
