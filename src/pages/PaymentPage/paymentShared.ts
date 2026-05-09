import { generatePath } from 'react-router-dom';

import { RoutePath } from 'config/router/paths';

export function formatCurrency(value: number): string {
  return `${value.toLocaleString('ru-RU')} ₽`;
}

export function formatTimer(expiresAt: string): string {
  const diff = Math.max(new Date(expiresAt).getTime() - Date.now(), 0);
  const totalSeconds = Math.floor(diff / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function getTimeLeftMs(expiresAt: string): number {
  return Math.max(new Date(expiresAt).getTime() - Date.now(), 0);
}

export function buildCoursePath(courseId: number): string {
  return generatePath(RoutePath.course, { id: String(courseId) });
}

export function buildSbpUrl(token: string, receiptEmail: string): string {
  const url = new URL(generatePath(RoutePath.paymentSbp, { token }), window.location.origin);

  if (receiptEmail.trim()) {
    url.searchParams.set('email', receiptEmail.trim());
  }

  return url.toString();
}

export function buildQrImageUrl(targetUrl: string): string {
  return `https://api.qrserver.com/v1/create-qr-code/?size=320x320&data=${encodeURIComponent(targetUrl)}`;
}

export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}
