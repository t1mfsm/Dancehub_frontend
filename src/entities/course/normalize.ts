import type { ScheduleEntry } from 'config/cards';
import { parseCourseActivityStatus } from 'config/courseActivity';
import type { CourseLevel } from 'config/levels';
import { formatClockToHhMm } from 'utils/dateUtils';

import type { CourseDetailClient } from './client';
import type { CourseDetailServer, ScheduleEntryServer } from './server';

const LEVEL_MAP: Record<string, CourseLevel> = {
  beginner: 'Начинающие',
  intermediate: 'Средний уровень',
  advanced: 'Продвинутые',
  any: 'Любой уровень',
};

function formatShortDate(iso: string): string {
  if (!iso) {
    return '';
  }

  const d = new Date(iso);

  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function normalizeScheduleEntry(entry: ScheduleEntryServer): ScheduleEntry {
  return {
    weekday: entry.weekday,
    timeFrom: formatClockToHhMm(entry.time_from),
    timeTo: formatClockToHhMm(entry.time_to),
    location: entry.location ?? undefined,
  };
}

export function normalizeCourseDetail(data: CourseDetailServer): CourseDetailClient {
  return {
    id: data.id,
    name: data.name,
    type: data.dance_style,
    teacher: {
      id: data.teacher_id,
      name: data.teacher_name,
      bio: '',
      images: [],
      achievements: [],
      experience: 0,
      specializations: [],
      rating: 0,
      reviews: [],
    },
    level: LEVEL_MAP[data.level] ?? 'Любой уровень',
    dateFrom: formatShortDate(data.date_from),
    dateTo: formatShortDate(data.date_to),
    price: data.price,
    images: data.images ?? [],
    studio: data.studio,
    schedule: (data.schedule ?? []).map(normalizeScheduleEntry),
    city: data.city,
    description: data.description,
    capacity: data.capacity,
    spotsLeft: data.spots_left,
    music: {
      artist: data.music?.artist ?? '',
      track: data.music?.track ?? '',
      url: data.music?.url ?? '',
    },
    canEnroll: data.can_enroll ?? true,
    canCancelEnrollment: data.can_cancel_enrollment ?? true,
    canEdit: data.can_edit ?? true,
    firstLessonAt: data.first_lesson_at ?? undefined,
    viewerEnrollmentStatus: (data.viewer_enrollment_status as
      | 'active'
      | 'completed'
      | 'cancelled'
      | 'pending'
      | null
      | undefined) ?? null,
    viewerPaid: data.viewer_paid ?? false,
    viewerPaymentOrder: data.viewer_payment_order
      ? {
          id: data.viewer_payment_order.id,
          orderNumber: data.viewer_payment_order.order_number,
          token: data.viewer_payment_order.token,
          amount: data.viewer_payment_order.amount,
          status: data.viewer_payment_order.status,
          expiresAt: data.viewer_payment_order.expires_at,
          paidAt: data.viewer_payment_order.paid_at ?? null,
          receiptEmail: data.viewer_payment_order.receipt_email ?? '',
          paymentMethod: data.viewer_payment_order.payment_method ?? '',
          courseId: data.viewer_payment_order.course_id,
          courseName: data.viewer_payment_order.course_name,
        }
      : null,
    activityStatus: parseCourseActivityStatus(data.status),
  };
}
