import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { addDays, format } from 'date-fns';
import {
  CalendarPlus,
  CheckCircle2,
  Clock,
  Dumbbell,
  MapPin,
  Plus,
  Sparkles,
  UserCheck,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { useGymStore } from '@/src/store/useGymStore';
import { formatDisplayDate, formatPhoneDisplay } from '@/src/lib/formatters';
import { cn } from '@/src/lib/utils';
import { Avatar } from '@/src/components/common/Avatar';
import { CallButton, WhatsAppButton } from '@/src/components/common/ContactActions';
import { EmptyState } from '@/src/components/common/EmptyState';
import { BottomSheet } from '@/src/components/mobile/BottomSheet';
import { Button } from '@/src/components/ui/button';
import { Input, Select, Textarea } from '@/src/components/ui/input';
import type {
  BookingStatus,
  BookingType,
  ClassBooking,
  ClassSession,
  PaymentMode,
} from '@/src/types';

type TabKey = 'schedule' | 'trials' | 'templates';

const BOOKING_STATUS_META: Record<BookingStatus, { label: string; className: string }> = {
  booked: {
    label: 'Confirmed',
    className: 'bg-[#1F9D6B]/12 text-[#167952] dark:text-[#3CD296]',
  },
  waitlisted: {
    label: 'Waitlisted',
    className: 'bg-[#E8B30C]/16 text-[#8C6A00] dark:text-[#F4CA3E]',
  },
  attended: {
    label: 'Attended',
    className: 'bg-[#2C5282]/14 text-[#2C5282] dark:text-[#7FB2F0]',
  },
  no_show: {
    label: 'No-Show',
    className: 'bg-[#D6403A]/12 text-[#B32D28] dark:text-[#F27A75]',
  },
  cancelled: {
    label: 'Cancelled',
    className: 'bg-[var(--surface-muted)] text-[var(--text-muted)]',
  },
};

function addMinutesToTime(hhmm: string, mins: number): string {
  const [h, m] = hhmm.split(':').map(Number);
  const total = (h || 0) * 60 + (m || 0) + mins;
  const endH = Math.floor(total / 60) % 24;
  const endM = total % 60;
  return `${String(endH).padStart(2, '0')}:${String(endM).padStart(2, '0')}`;
}

export default function ClassesPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const trainers = useGymStore((s) => s.trainers);
  const members = useGymStore((s) => s.members);
  const enquiries = useGymStore((s) => s.enquiries);
  const classes = useGymStore((s) => s.classes);
  const classSessions = useGymStore((s) => s.classSessions);
  const classBookings = useGymStore((s) => s.classBookings);
  const settings = useGymStore((s) => s.settings);

  const addClass = useGymStore((s) => s.addClass);
  const updateClass = useGymStore((s) => s.updateClass);
  const addClassSession = useGymStore((s) => s.addClassSession);
  const updateClassSessionStatus = useGymStore((s) => s.updateClassSessionStatus);
  const bookClass = useGymStore((s) => s.bookClass);
  const updateBookingStatus = useGymStore((s) => s.updateBookingStatus);
  const convertEnquiryToMember = useGymStore((s) => s.convertEnquiryToMember);

  const initialTab = (searchParams.get('tab') as TabKey) || 'schedule';
  const prefillEnquiryId = searchParams.get('enquiryId') || '';

  const [tab, setTab] = useState<TabKey>(
    ['schedule', 'trials', 'templates'].includes(initialTab) ? initialTab : 'schedule'
  );
  const todayIso = format(new Date(), 'yyyy-MM-dd');
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const [trialFilter, setTrialFilter] = useState<'all' | BookingStatus>('all');

  // Modals / Sheets
  const [bookingTarget, setBookingTarget] = useState<{
    session: ClassSession;
    defaultType: BookingType;
  } | null>(null);
  const [rosterSession, setRosterSession] = useState<ClassSession | null>(null);
  const [createClassOpen, setCreateClassOpen] = useState(false);
  const [createSessionOpen, setCreateSessionOpen] = useState(false);
  const [convertTarget, setConvertTarget] = useState<ClassBooking | null>(null);

  // Booking form state
  const [bookingType, setBookingType] = useState<BookingType>(prefillEnquiryId ? 'trial' : 'member');
  const [selectedMemberId, setSelectedMemberId] = useState('');
  const [selectedEnquiryId, setSelectedEnquiryId] = useState(prefillEnquiryId);
  const [trialMode, setTrialMode] = useState<'lead' | 'walkin'>(prefillEnquiryId ? 'lead' : 'walkin');
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [bookingNotes, setBookingNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Create class form
  const [clsTitle, setClsTitle] = useState('');
  const [clsCategory, setClsCategory] = useState('HIIT');
  const [clsTrainer, setClsTrainer] = useState(trainers[0]?.id ?? '');
  const [clsDuration, setClsDuration] = useState('50');
  const [clsCapacity, setClsCapacity] = useState('14');
  const [clsRoom, setClsRoom] = useState('Main Studio');
  const [clsDesc, setClsDesc] = useState('');

  // Create session form
  const [sesClassId, setSesClassId] = useState(classes[0]?.id ?? '');
  const [sesDate, setSesDate] = useState(todayIso);
  const [sesStartTime, setSesStartTime] = useState('07:30');
  const [sesTrainerId, setSesTrainerId] = useState(trainers[0]?.id ?? '');
  const [sesCapacity, setSesCapacity] = useState('14');
  const [sesRoom, setSesRoom] = useState('Main Studio');

  // Convert trial state
  const [convertTrainer, setConvertTrainer] = useState(trainers[0]?.id ?? '');
  const [convertMode, setConvertMode] = useState<PaymentMode>('UPI');

  const dateChoices = useMemo(() => {
    const base = new Date();
    return Array.from({ length: 7 }, (_, i) => {
      const d = addDays(base, i);
      return {
        iso: format(d, 'yyyy-MM-dd'),
        day: i === 0 ? 'Today' : i === 1 ? 'Tmrw' : format(d, 'EEE'),
        num: format(d, 'd MMM'),
      };
    });
  }, []);

  const classMap = useMemo(() => new Map(classes.map((c) => [c.id, c])), [classes]);
  const trainerMap = useMemo(() => new Map(trainers.map((t) => [t.id, t])), [trainers]);
  const memberMap = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const enquiryMap = useMemo(() => new Map(enquiries.map((e) => [e.id, e])), [enquiries]);
  const sessionMap = useMemo(() => new Map(classSessions.map((s) => [s.id, s])), [classSessions]);

  const bookingsBySession = useMemo(() => {
    const map = new Map<string, ClassBooking[]>();
    for (const b of classBookings) {
      const list = map.get(b.sessionId) ?? [];
      list.push(b);
      map.set(b.sessionId, list);
    }
    return map;
  }, [classBookings]);

  const filteredSessions = useMemo(() => {
    if (selectedDate === 'all') return classSessions;
    return classSessions.filter((s) => s.sessionDate === selectedDate);
  }, [classSessions, selectedDate]);

  const trialBookings = useMemo(() => {
    return classBookings
      .filter((b) => b.bookingType === 'trial')
      .filter((b) => (trialFilter === 'all' ? true : b.status === trialFilter))
      .sort((a, b) => {
        const sA = sessionMap.get(a.sessionId);
        const sB = sessionMap.get(b.sessionId);
        return `${sB?.sessionDate ?? ''} ${sB?.startTime ?? ''}`.localeCompare(
          `${sA?.sessionDate ?? ''} ${sA?.startTime ?? ''}`
        );
      });
  }, [classBookings, trialFilter, sessionMap]);

  const stats = useMemo(() => {
    const todaysSessions = classSessions.filter(
      (s) => s.sessionDate === todayIso && s.status !== 'cancelled'
    ).length;
    const confirmedMembers = classBookings.filter(
      (b) => b.bookingType === 'member' && (b.status === 'booked' || b.status === 'attended')
    ).length;
    const activeTrials = classBookings.filter(
      (b) => b.bookingType === 'trial' && (b.status === 'booked' || b.status === 'attended')
    ).length;
    const waitlistedCount = classBookings.filter((b) => b.status === 'waitlisted').length;
    return { todaysSessions, confirmedMembers, activeTrials, waitlistedCount };
  }, [classSessions, classBookings, todayIso]);

  const openBookModal = (session: ClassSession, defaultType: BookingType) => {
    setBookingTarget({ session, defaultType });
    setBookingType(prefillEnquiryId ? 'trial' : defaultType);
    setSelectedMemberId(members[0]?.id ?? '');
    setSelectedEnquiryId(
      prefillEnquiryId ||
        enquiries.find((e) => e.stage !== 'joined' && e.stage !== 'lost')?.id ||
        ''
    );
    setTrialMode(enquiries.some((e) => e.stage !== 'joined' && e.stage !== 'lost') ? 'lead' : 'walkin');
    setGuestName('');
    setGuestPhone('');
    setBookingNotes('');
  };

  const openScheduleModal = (classId?: string) => {
    const cls = classes.find((c) => c.id === classId) ?? classes[0];
    setSesClassId(cls?.id ?? '');
    setSesTrainerId(cls?.trainerId ?? trainers[0]?.id ?? '');
    setSesCapacity(String(cls?.capacity ?? 14));
    setSesRoom(cls?.room ?? 'Main Studio');
    setSesDate(selectedDate === 'all' ? todayIso : selectedDate);
    setSesStartTime('07:30');
    setCreateSessionOpen(true);
  };

  const handleBookSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingTarget || isSubmitting) return;
    setIsSubmitting(true);
    try {
      if (bookingType === 'member') {
        if (!selectedMemberId) {
          toast.error('Please select a member');
          return;
        }
        const res = await bookClass({
          sessionId: bookingTarget.session.id,
          bookingType: 'member',
          memberId: selectedMemberId,
          notes: bookingNotes,
        });
        toast.success(
          res.waitlisted
            ? 'Session full — member added to waitlist'
            : 'Member booked into class session'
        );
      } else {
        if (trialMode === 'lead') {
          if (!selectedEnquiryId) {
            toast.error('Select an enquiry or switch to Walk-in Guest');
            return;
          }
          const res = await bookClass({
            sessionId: bookingTarget.session.id,
            bookingType: 'trial',
            enquiryId: selectedEnquiryId,
            notes: bookingNotes,
          });
          toast.success(
            res.waitlisted
              ? 'Session full — trial guest added to waitlist'
              : 'Trial session booked & lead moved to Trial stage'
          );
        } else {
          if (!guestName.trim() || guestPhone.trim().length < 6) {
            toast.error('Enter guest name and valid phone number');
            return;
          }
          const res = await bookClass({
            sessionId: bookingTarget.session.id,
            bookingType: 'trial',
            guestName: guestName.trim(),
            guestPhone: guestPhone.trim(),
            notes: bookingNotes,
          });
          toast.success(
            res.waitlisted
              ? 'Session full — walk-in trial added to waitlist'
              : `Trial booked for ${guestName.trim()}`
          );
        }
      }
      setBookingTarget(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Booking failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleBookingStatus = async (booking: ClassBooking, nextStatus: BookingStatus) => {
    try {
      const res = await updateBookingStatus(booking.id, nextStatus);
      const label = BOOKING_STATUS_META[nextStatus].label;
      if (res.promoted) {
        toast.success(`Updated to ${label}. Next waitlisted guest promoted automatically.`);
      } else if (res.attendanceCreated) {
        toast.success('Marked Attended & logged daily floor check-in');
      } else {
        toast.success(`Booking marked ${label}`);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to update status');
    }
  };

  const handleCreateClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clsTitle.trim() || !clsTrainer || isSubmitting) {
      toast.error('Enter class title and select a trainer');
      return;
    }
    setIsSubmitting(true);
    try {
      await addClass({
        title: clsTitle.trim(),
        category: clsCategory.trim() || 'Conditioning',
        trainerId: clsTrainer,
        durationMinutes: Math.max(15, Number(clsDuration) || 50),
        capacity: Math.max(1, Number(clsCapacity) || 14),
        room: clsRoom.trim() || 'Main Studio',
        description: clsDesc.trim(),
      });
      toast.success(`Class "${clsTitle.trim()}" created`);
      setClsTitle('');
      setClsDesc('');
      setCreateClassOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to create class');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    const cls = classMap.get(sesClassId);
    if (!cls || isSubmitting) {
      toast.error('Select a class template');
      return;
    }
    setIsSubmitting(true);
    try {
      await addClassSession({
        classId: cls.id,
        trainerId: sesTrainerId || cls.trainerId,
        sessionDate: sesDate,
        startTime: sesStartTime,
        endTime: addMinutesToTime(sesStartTime, cls.durationMinutes),
        capacity: Math.max(1, Number(sesCapacity) || cls.capacity),
        room: sesRoom.trim() || cls.room,
      });
      toast.success(`Scheduled ${cls.title} on ${formatDisplayDate(sesDate)}`);
      setSelectedDate(sesDate);
      setCreateSessionOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to schedule session');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConvertTrial = async () => {
    if (!convertTarget?.enquiryId || isSubmitting) return;
    setIsSubmitting(true);
    try {
      const created = await convertEnquiryToMember(
        convertTarget.enquiryId,
        convertTrainer || trainers[0]?.id || '',
        convertMode
      );
      if (created) {
        toast.success(`${created.name} converted to active member!`);
        setConvertTarget(null);
        navigate(`/members/${created.id}`);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to convert trial');
    } finally {
      setIsSubmitting(false);
    }
  };

  const rosterBookings = rosterSession ? bookingsBySession.get(rosterSession.id) ?? [] : [];
  const rosterClass = rosterSession ? classMap.get(rosterSession.classId) : undefined;
  const openEnquiries = enquiries.filter((e) => e.stage !== 'joined' && e.stage !== 'lost');

  return (
    <div className="space-y-5">
      {/* Header row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-[var(--text-muted)]">
          Manage group classes, trainer batches, member waitlists, and walk-in trial bookings
        </p>
        <div className="flex items-center gap-2 shrink-0">
          <Button type="button" variant="outline" size="sm" onClick={() => openScheduleModal()}>
            <CalendarPlus className="h-4 w-4" />
            <span>Schedule Session</span>
          </Button>
          <Button type="button" size="sm" onClick={() => setCreateClassOpen(true)}>
            <Plus className="h-4 w-4" />
            <span>New Class</span>
          </Button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="text-xs text-[var(--text-muted)]">Today&apos;s Sessions</p>
          <p className="mt-1.5 text-2xl font-bold text-[var(--text)] tabular-nums">
            {stats.todaysSessions}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="text-xs text-[var(--text-muted)]">Member Bookings</p>
          <p className="mt-1.5 text-2xl font-bold text-[#1F9D6B] tabular-nums">
            {stats.confirmedMembers}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="text-xs text-[var(--text-muted)]">Trial Bookings</p>
          <p className="mt-1.5 text-2xl font-bold text-[#F26A1B] tabular-nums">
            {stats.activeTrials}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="text-xs text-[var(--text-muted)]">Waitlisted</p>
          <p className="mt-1.5 text-2xl font-bold text-[#D69E00] tabular-nums">
            {stats.waitlistedCount}
          </p>
        </div>
      </div>

      {/* Segmented Navigation Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-2">
        {[
          { id: 'schedule' as TabKey, label: 'Schedule & Sessions', count: classSessions.length },
          { id: 'trials' as TabKey, label: 'Trial Bookings', count: classBookings.filter((b) => b.bookingType === 'trial').length },
          { id: 'templates' as TabKey, label: 'Class Templates', count: classes.length },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={cn(
              'rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer tabular-nums transition-colors',
              tab === item.id
                ? 'bg-[#121316] text-white dark:bg-[#F26A1B]'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            )}
          >
            {item.label} ({item.count})
          </button>
        ))}
      </div>

      {/* TAB 1: Schedule & Sessions */}
      {tab === 'schedule' && (
        <div className="space-y-4">
          {/* Date Picker Strip */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {dateChoices.map((d) => {
              const count = classSessions.filter((s) => s.sessionDate === d.iso).length;
              return (
                <button
                  key={d.iso}
                  type="button"
                  onClick={() => setSelectedDate(d.iso)}
                  className={cn(
                    'flex min-w-[78px] flex-col items-center rounded-2xl border px-3 py-2.5 text-center transition-colors cursor-pointer shrink-0',
                    selectedDate === d.iso
                      ? 'border-[#F26A1B] bg-[#F26A1B] text-white'
                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-muted)]'
                  )}
                >
                  <span className="text-[11px] font-semibold">{d.day}</span>
                  <span className="text-xs font-bold tabular-nums">{d.num}</span>
                  <span
                    className={cn(
                      'mt-0.5 text-[10px] tabular-nums',
                      selectedDate === d.iso ? 'text-white/85' : 'text-[var(--text-muted)]'
                    )}
                  >
                    {count} {count === 1 ? 'class' : 'classes'}
                  </span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setSelectedDate('all')}
              className={cn(
                'flex min-w-[72px] flex-col items-center justify-center rounded-2xl border px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer shrink-0 self-stretch',
                selectedDate === 'all'
                  ? 'border-[#F26A1B] bg-[#F26A1B] text-white'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-muted)]'
              )}
            >
              All Days
            </button>
          </div>

          {filteredSessions.length === 0 ? (
            <EmptyState
              icon={Dumbbell}
              title="No sessions scheduled"
              description="Schedule a group class session for this date to accept member and trial bookings."
              actionLabel="Schedule Session"
              onAction={() => openScheduleModal()}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredSessions.map((session) => {
                const cls = classMap.get(session.classId);
                const trainer = trainerMap.get(session.trainerId);
                const sesBookings = bookingsBySession.get(session.id) ?? [];
                const confirmed = sesBookings.filter(
                  (b) => b.status === 'booked' || b.status === 'attended'
                );
                const trialCount = confirmed.filter((b) => b.bookingType === 'trial').length;
                const waitlistCount = sesBookings.filter((b) => b.status === 'waitlisted').length;
                const fillPct = Math.min(100, Math.round((confirmed.length / session.capacity) * 100));
                const isFull = confirmed.length >= session.capacity;

                return (
                  <div
                    key={session.id}
                    className={cn(
                      'rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 flex flex-col justify-between gap-4',
                      session.status === 'cancelled' && 'opacity-65'
                    )}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-[var(--text-muted)]">
                            {cls?.category ?? 'Class'} · {formatDisplayDate(session.sessionDate)}
                          </p>
                          <h3 className="mt-0.5 text-base font-bold text-[var(--text)] truncate">
                            {cls?.title ?? 'Studio Session'}
                          </h3>
                        </div>
                        <span
                          className={cn(
                            'text-[11px] font-semibold whitespace-nowrap shrink-0',
                            session.status === 'cancelled'
                              ? 'text-[#D6403A]'
                              : session.status === 'completed'
                              ? 'text-[#1F9D6B]'
                              : isFull
                              ? 'text-[#D69E00]'
                              : 'text-[var(--text-muted)]'
                          )}
                        >
                          {session.status === 'cancelled'
                            ? 'Cancelled'
                            : session.status === 'completed'
                            ? 'Completed'
                            : isFull
                            ? 'Full · Waitlist'
                            : `${session.capacity - confirmed.length} open`}
                        </span>
                      </div>

                      <div className="mt-3 space-y-1.5 text-xs text-[var(--text-muted)]">
                        <p className="flex items-center gap-2 tabular-nums">
                          <Clock className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            {session.startTime} – {session.endTime}
                          </span>
                        </p>
                        <p className="flex items-center gap-2">
                          <MapPin className="h-3.5 w-3.5 shrink-0" />
                          <span>{session.room}</span>
                        </p>
                        {trainer && (
                          <div className="flex items-center gap-2 pt-1">
                            <Avatar
                              name={trainer.name}
                              color={trainer.avatarColor}
                              size="sm"
                              className="h-6 w-6 text-[10px]"
                            />
                            <span className="font-medium text-[var(--text)]">{trainer.name}</span>
                          </div>
                        )}
                      </div>

                      {/* Capacity Bar */}
                      <div className="mt-4">
                        <div className="flex items-center justify-between text-[11px] tabular-nums">
                          <span className="font-semibold text-[var(--text)]">
                            {confirmed.length} / {session.capacity} booked
                          </span>
                          <span className="text-[var(--text-muted)]">
                            {trialCount} trial{trialCount === 1 ? '' : 's'}
                            {waitlistCount > 0 ? ` · ${waitlistCount} waitlisted` : ''}
                          </span>
                        </div>
                        <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
                          <div
                            className={cn(
                              'h-full rounded-full transition-all',
                              isFull ? 'bg-[#E8B30C]' : 'bg-[#F26A1B]'
                            )}
                            style={{ width: `${fillPct}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-3">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="flex-1"
                        onClick={() => setRosterSession(session)}
                      >
                        <Users className="h-3.5 w-3.5" />
                        <span>Roster ({sesBookings.length})</span>
                      </Button>
                      {session.status === 'scheduled' && (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            variant="ink"
                            className="flex-1"
                            onClick={() => openBookModal(session, 'member')}
                          >
                            <UserPlus className="h-3.5 w-3.5" />
                            <span>Book</span>
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => openBookModal(session, 'trial')}
                          >
                            <Sparkles className="h-3.5 w-3.5" />
                            <span>Trial</span>
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Trial Bookings */}
      {tab === 'trials' && (
        <div className="space-y-4">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {(['all', 'booked', 'waitlisted', 'attended', 'no_show', 'cancelled'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setTrialFilter(st)}
                className={cn(
                  'rounded-xl border px-3 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors',
                  trialFilter === st
                    ? 'border-[#121316] bg-[#121316] text-white dark:border-[#F26A1B] dark:bg-[#F26A1B]'
                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)]'
                )}
              >
                {st === 'all' ? 'All Trials' : BOOKING_STATUS_META[st].label}
              </button>
            ))}
          </div>

          {trialBookings.length === 0 ? (
            <EmptyState
              icon={Sparkles}
              title="No trial bookings yet"
              description="Book walk-in visitors or leads into any upcoming class session to track attendance and conversions."
              actionLabel="Browse Schedule"
              onAction={() => setTab('schedule')}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {trialBookings.map((booking) => {
                const session = sessionMap.get(booking.sessionId);
                const cls = session ? classMap.get(session.classId) : undefined;
                const enquiry = booking.enquiryId ? enquiryMap.get(booking.enquiryId) : undefined;
                const name = booking.guestName || enquiry?.name || 'Trial Guest';
                const phone = booking.guestPhone || enquiry?.phone || '';
                const meta = BOOKING_STATUS_META[booking.status];
                const isConverted = enquiry?.stage === 'joined';

                return (
                  <div
                    key={booking.id}
                    className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 flex flex-col justify-between gap-3.5"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="text-base font-bold text-[var(--text)] truncate">{name}</h3>
                          <p className="mt-0.5 text-xs text-[var(--text-muted)] tabular-nums">
                            {cls?.title ?? 'Class Trial'}
                            {session
                              ? ` · ${formatDisplayDate(session.sessionDate)} at ${session.startTime}`
                              : ''}
                          </p>
                          {phone && (
                            <p className="mt-0.5 text-xs text-[var(--text-muted)] tabular-nums">
                              {formatPhoneDisplay(phone)}
                            </p>
                          )}
                        </div>
                        <span
                          className={cn(
                            'rounded-lg px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap shrink-0',
                            meta.className
                          )}
                        >
                          {meta.label}
                        </span>
                      </div>
                      {booking.notes && (
                        <p className="mt-2.5 text-xs text-[var(--text-muted)] leading-relaxed">
                          {booking.notes}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3">
                      <div className="flex items-center gap-1.5">
                        {phone && <CallButton phone={phone} name={name} />}
                        {phone && (
                          <WhatsAppButton
                            phone={phone}
                            name={name}
                            amount={1500}
                            dueDate={session?.sessionDate ?? todayIso}
                            customMessage={`Hi ${name.split(' ')[0]}, reminder for your ${cls?.title ?? 'trial'} session at ${settings.gymName}${session ? ` on ${formatDisplayDate(session.sessionDate)} at ${session.startTime}` : ''}. See you at the studio!`}
                          />
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {booking.status === 'booked' && (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => handleBookingStatus(booking, 'attended')}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5 text-[#1F9D6B]" />
                              <span>Attended</span>
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => handleBookingStatus(booking, 'no_show')}
                            >
                              <span>No-Show</span>
                            </Button>
                          </>
                        )}
                        {booking.enquiryId && !isConverted && booking.status !== 'cancelled' && (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => setConvertTarget(booking)}
                          >
                            <UserCheck className="h-3.5 w-3.5" />
                            <span>Join</span>
                          </Button>
                        )}
                        {isConverted && (
                          <span className="text-xs font-semibold text-[#1F9D6B]">Joined Member</span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Class Templates */}
      {tab === 'templates' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {classes.map((cls) => {
            const trainer = trainerMap.get(cls.trainerId);
            const upcomingCount = classSessions.filter(
              (s) => s.classId === cls.id && s.sessionDate >= todayIso && s.status !== 'cancelled'
            ).length;
            return (
              <div
                key={cls.id}
                className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-[#F26A1B]">{cls.category}</p>
                      <h3 className="mt-0.5 text-lg font-bold text-[var(--text)]">{cls.title}</h3>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await updateClass(cls.id, { active: !cls.active });
                          toast.success(`${cls.title} ${cls.active ? 'paused' : 'activated'}`);
                        } catch (error) {
                          toast.error(error instanceof Error ? error.message : 'Update failed');
                        }
                      }}
                      className="text-xs font-semibold text-[var(--text-muted)] hover:text-[#F26A1B] cursor-pointer"
                    >
                      {cls.active ? 'Active' : 'Paused'}
                    </button>
                  </div>
                  <p className="mt-2 text-xs text-[var(--text-muted)] leading-relaxed">
                    {cls.description || 'Coached group workout session.'}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)] tabular-nums">
                    <span>{cls.durationMinutes} min</span>
                    <span aria-hidden="true">·</span>
                    <span>Cap {cls.capacity}</span>
                    <span aria-hidden="true">·</span>
                    <span>{cls.room}</span>
                  </div>
                  {trainer && (
                    <div className="mt-3 flex items-center gap-2">
                      <Avatar
                        name={trainer.name}
                        color={trainer.avatarColor}
                        size="sm"
                        className="h-6 w-6 text-[10px]"
                      />
                      <span className="text-xs font-medium text-[var(--text)]">{trainer.name}</span>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between border-t border-[var(--border)] pt-3">
                  <span className="text-xs text-[var(--text-muted)] tabular-nums">
                    {upcomingCount} upcoming
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => openScheduleModal(cls.id)}
                  >
                    <CalendarPlus className="h-3.5 w-3.5" />
                    <span>Schedule</span>
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Book Member / Trial Sheet */}
      <BottomSheet
        open={Boolean(bookingTarget)}
        onClose={() => setBookingTarget(null)}
        title={bookingType === 'trial' ? 'Book Trial Session' : 'Book Member into Class'}
        subtitle={
          bookingTarget
            ? `${classMap.get(bookingTarget.session.classId)?.title ?? 'Session'} · ${formatDisplayDate(bookingTarget.session.sessionDate)} at ${bookingTarget.session.startTime}`
            : ''
        }
        desktopMode="modal"
      >
        <form onSubmit={handleBookSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[var(--surface-muted)] p-1">
            <button
              type="button"
              onClick={() => setBookingType('member')}
              className={cn(
                'rounded-lg py-2 text-xs font-semibold cursor-pointer transition-colors',
                bookingType === 'member'
                  ? 'bg-[var(--surface)] text-[var(--text)] shadow-sm'
                  : 'text-[var(--text-muted)]'
              )}
            >
              Existing Member
            </button>
            <button
              type="button"
              onClick={() => setBookingType('trial')}
              className={cn(
                'rounded-lg py-2 text-xs font-semibold cursor-pointer transition-colors',
                bookingType === 'trial'
                  ? 'bg-[var(--surface)] text-[var(--text)] shadow-sm'
                  : 'text-[var(--text-muted)]'
              )}
            >
              Trial Guest / Lead
            </button>
          </div>

          {bookingType === 'member' ? (
            <div>
              <label className="block text-xs font-semibold mb-1.5">Select Member</label>
              <Select
                value={selectedMemberId}
                onChange={(e) => setSelectedMemberId(e.target.value)}
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.code})
                  </option>
                ))}
              </Select>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center gap-3 text-xs">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    checked={trialMode === 'lead'}
                    onChange={() => setTrialMode('lead')}
                    className="accent-[#F26A1B]"
                  />
                  <span>From Enquiries</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    checked={trialMode === 'walkin'}
                    onChange={() => setTrialMode('walkin')}
                    className="accent-[#F26A1B]"
                  />
                  <span>New Walk-in Guest</span>
                </label>
              </div>

              {trialMode === 'lead' ? (
                <div>
                  <label className="block text-xs font-semibold mb-1.5">Select Enquiry / Lead</label>
                  <Select
                    value={selectedEnquiryId}
                    onChange={(e) => setSelectedEnquiryId(e.target.value)}
                  >
                    <option value="">Choose a lead...</option>
                    {openEnquiries.map((eq) => (
                      <option key={eq.id} value={eq.id}>
                        {eq.name} ({eq.source} · {eq.stage})
                      </option>
                    ))}
                  </Select>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1.5">Guest Name</label>
                    <Input
                      value={guestName}
                      onChange={(e) => setGuestName(e.target.value)}
                      placeholder="e.g. Rohan Mehta"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1.5">Phone Number</label>
                    <Input
                      value={guestPhone}
                      maxLength={15}
                      onChange={(e) => setGuestPhone(e.target.value)}
                      placeholder="98XXXXXXXX"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold mb-1.5">Notes (Optional)</label>
            <Textarea
              value={bookingNotes}
              onChange={(e) => setBookingNotes(e.target.value)}
              placeholder="Goals, injuries, or follow-up reminder..."
            />
          </div>

          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting
              ? 'Saving...'
              : bookingType === 'trial'
              ? 'Confirm Trial Booking'
              : 'Confirm Member Booking'}
          </Button>
        </form>
      </BottomSheet>

      {/* Session Roster Sheet */}
      <BottomSheet
        open={Boolean(rosterSession)}
        onClose={() => setRosterSession(null)}
        title={rosterClass?.title ?? 'Session Roster'}
        subtitle={
          rosterSession
            ? `${formatDisplayDate(rosterSession.sessionDate)} · ${rosterSession.startTime}–${rosterSession.endTime} · ${rosterSession.room}`
            : ''
        }
        desktopMode="modal"
      >
        {rosterSession && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-[var(--text-muted)] tabular-nums">
                {rosterBookings.filter((b) => b.status === 'booked' || b.status === 'attended').length} /{' '}
                {rosterSession.capacity} confirmed
              </p>
              <div className="flex items-center gap-2">
                {rosterSession.status === 'scheduled' && (
                  <>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        try {
                          await updateClassSessionStatus(rosterSession.id, 'completed');
                          setRosterSession({ ...rosterSession, status: 'completed' });
                          toast.success('Session marked completed');
                        } catch (error) {
                          toast.error(error instanceof Error ? error.message : 'Update failed');
                        }
                      }}
                    >
                      Complete
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      onClick={async () => {
                        try {
                          await updateClassSessionStatus(rosterSession.id, 'cancelled');
                          setRosterSession({ ...rosterSession, status: 'cancelled' });
                          toast.success('Session cancelled');
                        } catch (error) {
                          toast.error(error instanceof Error ? error.message : 'Update failed');
                        }
                      }}
                    >
                      Cancel Class
                    </Button>
                  </>
                )}
              </div>
            </div>

            {rosterBookings.length === 0 ? (
              <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                No bookings yet. Add a member or trial guest from the schedule card.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border)]">
                {rosterBookings.map((b) => {
                  const member = b.memberId ? memberMap.get(b.memberId) : undefined;
                  const enquiry = b.enquiryId ? enquiryMap.get(b.enquiryId) : undefined;
                  const displayName =
                    b.bookingType === 'member'
                      ? member?.name ?? 'Member'
                      : b.guestName || enquiry?.name || 'Trial Guest';
                  const meta = BOOKING_STATUS_META[b.status];

                  return (
                    <div
                      key={b.id}
                      className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[var(--text)] truncate">
                          {displayName}{' '}
                          <span className="text-xs font-normal text-[var(--text-muted)]">
                            · {b.bookingType === 'trial' ? 'Trial' : 'Member'}
                          </span>
                        </p>
                        <p className={cn('text-[11px] font-semibold', meta.className, 'inline-block mt-0.5 rounded px-1.5 py-0.5')}>
                          {meta.label}
                        </p>
                      </div>
                      {b.status !== 'cancelled' && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          {b.status !== 'attended' && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => handleBookingStatus(b, 'attended')}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5 text-[#1F9D6B]" />
                              <span>Check In</span>
                            </Button>
                          )}
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => handleBookingStatus(b, 'cancelled')}
                            aria-label="Cancel booking"
                          >
                            <XCircle className="h-3.5 w-3.5 text-[#D6403A]" />
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </BottomSheet>

      {/* New Class Template Sheet */}
      <BottomSheet
        open={createClassOpen}
        onClose={() => setCreateClassOpen(false)}
        title="Create Group Class"
        subtitle="Add a reusable workout template for your studio"
        desktopMode="modal"
      >
        <form onSubmit={handleCreateClass} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1.5">Class Title</label>
            <Input
              value={clsTitle}
              onChange={(e) => setClsTitle(e.target.value)}
              placeholder="e.g. Kettlebell Conditioning"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1.5">Category</label>
              <Select value={clsCategory} onChange={(e) => setClsCategory(e.target.value)}>
                <option value="HIIT">HIIT</option>
                <option value="Strength">Strength</option>
                <option value="Mobility">Mobility</option>
                <option value="Conditioning">Conditioning</option>
                <option value="Fat Loss">Fat Loss</option>
                <option value="Yoga">Yoga</option>
              </Select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">Lead Trainer</label>
              <Select value={clsTrainer} onChange={(e) => setClsTrainer(e.target.value)}>
                {trainers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1.5">Duration (m)</label>
              <Input
                type="number"
                min={15}
                max={240}
                value={clsDuration}
                onChange={(e) => setClsDuration(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">Capacity</label>
              <Input
                type="number"
                min={1}
                max={200}
                value={clsCapacity}
                onChange={(e) => setClsCapacity(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">Room</label>
              <Input value={clsRoom} onChange={(e) => setClsRoom(e.target.value)} />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1.5">Description</label>
            <Textarea
              value={clsDesc}
              onChange={(e) => setClsDesc(e.target.value)}
              placeholder="Workout focus and equipment used..."
            />
          </div>
          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? 'Saving...' : 'Create Class Template'}
          </Button>
        </form>
      </BottomSheet>

      {/* Schedule Session Sheet */}
      <BottomSheet
        open={createSessionOpen}
        onClose={() => setCreateSessionOpen(false)}
        title="Schedule Class Session"
        subtitle="Open a dated slot for members and trial guests"
        desktopMode="modal"
      >
        <form onSubmit={handleCreateSession} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1.5">Class Template</label>
            <Select
              value={sesClassId}
              onChange={(e) => {
                setSesClassId(e.target.value);
                const c = classMap.get(e.target.value);
                if (c) {
                  setSesTrainerId(c.trainerId);
                  setSesCapacity(String(c.capacity));
                  setSesRoom(c.room);
                }
              }}
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title} ({c.durationMinutes} min)
                </option>
              ))}
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1.5">Date</label>
              <Input
                type="date"
                value={sesDate}
                onChange={(e) => setSesDate(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">Start Time</label>
              <Input
                type="time"
                value={sesStartTime}
                onChange={(e) => setSesStartTime(e.target.value)}
              />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1.5">Trainer</label>
              <Select value={sesTrainerId} onChange={(e) => setSesTrainerId(e.target.value)}>
                {trainers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">Capacity</label>
              <Input
                type="number"
                min={1}
                value={sesCapacity}
                onChange={(e) => setSesCapacity(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">Room</label>
              <Input value={sesRoom} onChange={(e) => setSesRoom(e.target.value)} />
            </div>
          </div>
          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? 'Scheduling...' : 'Add to Schedule'}
          </Button>
        </form>
      </BottomSheet>

      {/* Convert Trial Lead to Member Sheet */}
      <BottomSheet
        open={Boolean(convertTarget)}
        onClose={() => setConvertTarget(null)}
        title="Convert Trial to Member"
        subtitle={convertTarget?.guestName ?? 'Trial Guest'}
        desktopMode="modal"
      >
        <div className="space-y-4">
          <p className="text-xs text-[var(--text-muted)]">
            Converts this trial guest&apos;s enquiry into an active member profile and logs initial fee payment.
          </p>
          <div>
            <label className="block text-xs font-semibold mb-1.5">Assign Trainer</label>
            <Select value={convertTrainer} onChange={(e) => setConvertTrainer(e.target.value)}>
              {trainers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1.5">Initial Payment Mode</label>
            <Select
              value={convertMode}
              onChange={(e) => setConvertMode(e.target.value as PaymentMode)}
            >
              <option value="UPI">UPI</option>
              <option value="Cash">Cash</option>
              <option value="Card">Card</option>
            </Select>
          </div>
          <Button
            type="button"
            className="w-full"
            disabled={isSubmitting}
            onClick={handleConvertTrial}
          >
            {isSubmitting ? 'Converting...' : 'Convert & Open Profile'}
          </Button>
        </div>
      </BottomSheet>
    </div>
  );
}
