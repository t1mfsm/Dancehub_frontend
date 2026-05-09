import cn from 'classnames';
import * as React from 'react';
import { generatePath, useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { Button, ScreenSpinner } from 'components/common';
import { ENDPOINTS } from 'config/api';
import { RoutePath } from 'config/router/paths';
import type { PayBySbpPayloadServer, PaymentOrderResponseServer } from 'entities/payment';
import type { ErrorResponse } from 'store/globals/api/types';
import { useRootStore } from 'store/globals/root';

import s from './PaymentPage.module.scss';
import { buildCoursePath, formatCurrency, formatTimer, getTimeLeftMs, isValidEmail } from './paymentShared';

const PaymentSbpPage: React.FC = () => {
  const { token } = useParams<{ token: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const rootStore = useRootStore();

  const [data, setData] = React.useState<PaymentOrderResponseServer | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [receiptEmail, setReceiptEmail] = React.useState(searchParams.get('email') ?? '');
  const [emailError, setEmailError] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [showSuccess, setShowSuccess] = React.useState(false);

  const loadOrder = React.useCallback(async () => {
    if (!token) {
      return;
    }

    setLoading(true);
    const response = await rootStore.apiStore
      .createExtendedRequest<PaymentOrderResponseServer, ErrorResponse>({
        ...ENDPOINTS.payments.detail(token),
        showExpectedError: false,
        showUnexpectedError: true,
      })
      .call();

    setLoading(false);

    if (response.isError) {
      navigate(RoutePath.home, { replace: true });

      return;
    }

    setData(response.data);
    setReceiptEmail((current) => current || response.data.payment_order.receipt_email || '');
    setShowSuccess(response.data.payment_order.status === 'paid');
  }, [navigate, rootStore, token]);

  React.useEffect(() => {
    void loadOrder();
  }, [loadOrder]);

  const order = data?.payment_order ?? null;
  const timeLeftMs = React.useMemo(
    () => (order ? getTimeLeftMs(order.expires_at) : 0),
    [order]
  );

  React.useEffect(() => {
    if (!order || order.status === 'paid') {
      return undefined;
    }

    if (order.status === 'expired' || order.status === 'cancelled' || timeLeftMs <= 0) {
      const timeout = window.setTimeout(() => {
        navigate(buildCoursePath(order.course_id), { replace: true });
      }, 900);

      return () => {
        window.clearTimeout(timeout);
      };
    }

    const timer = window.setInterval(() => {
      setData((current) => (current ? { ...current } : current));
    }, 1000);

    return () => {
      window.clearInterval(timer);
    };
  }, [navigate, order, timeLeftMs]);

  const handlePay = React.useCallback(async () => {
    if (!token) {
      return;
    }

    if (!isValidEmail(receiptEmail)) {
      setEmailError('Введите корректный email для получения чека.');

      return;
    }

    setSubmitting(true);
    const payload: PayBySbpPayloadServer = {
      receipt_email: receiptEmail.trim(),
    };

    const response = await rootStore.apiStore
      .createExtendedRequest<PaymentOrderResponseServer, ErrorResponse>({
        ...ENDPOINTS.payments.paySbp(token),
        showExpectedError: false,
        showUnexpectedError: true,
      })
      .call({ data: payload });

    setSubmitting(false);

    if (response.isError) {
      return;
    }

    setData(response.data);
    setShowSuccess(true);
    void rootStore.coursesStore.loadCourses();
    void rootStore.notificationsStore.load();
  }, [receiptEmail, rootStore, token]);

  if (!token) {
    return null;
  }

  if (loading || !data || !order) {
    return <ScreenSpinner />;
  }

  if (order.status === 'expired' || order.status === 'cancelled' || timeLeftMs <= 0) {
    return (
      <div className={s.expiredScreen}>
        <h1 className={s.expiredTitle}>Время оплаты истекло</h1>
        <p className={s.expiredText}>
          Заказ отменён автоматически. Сейчас вернём вас на страницу курса.
        </p>
      </div>
    );
  }

  return (
    <>
      <div className={s.page}>
        <section className={s.hero}>
          <div className={s.heroTop}>
            <div>
              <span className={s.badge}>СБП</span>
              <h1 className={s.title}>Оплата заказа {order.order_number}</h1>
              <p className={s.subtitle}>
                Подтвердите оплату через СБП. После успешного платежа запись на курс станет активной.
              </p>
            </div>
            <div className={cn(s.timer, timeLeftMs <= 5 * 60 * 1000 && s.timerWarning)}>
              <span className={s.timerLabel}>Осталось на оплату</span>
              <div className={s.timerValue}>{formatTimer(order.expires_at)}</div>
            </div>
          </div>
        </section>

        <div className={s.content}>
          <section className={s.panel}>
            <h2 className={s.sectionTitle}>Подтверждение оплаты</h2>
            <div className={s.emailWrap}>
              <label className={s.label} htmlFor="sbpReceiptEmail">
                Email для чека
              </label>
              <input
                id="sbpReceiptEmail"
                type="email"
                className={cn(s.input, emailError && s.inputError)}
                placeholder="you@example.com"
                value={receiptEmail}
                onChange={(event) => {
                  setReceiptEmail(event.target.value);
                  setEmailError('');
                }}
              />
              {emailError && <span className={s.fieldError}>{emailError}</span>}
            </div>
            <div className={s.emptyState}>
              <strong>Курс: {order.course_name}</strong>
              <span className={s.muted}>
                Нажмите кнопку ниже, чтобы завершить mock-оплату через СБП и получить электронный чек.
              </span>
            </div>
            <div className={s.actions}>
              <Button mode="purple" className={s.actionButton} onClick={handlePay} disabled={submitting}>
                {submitting ? 'Подтверждаем оплату...' : 'Оплатить'}
              </Button>
              <Button
                mode="dark"
                className={s.actionButton}
                onClick={() => navigate(buildCoursePath(order.course_id))}
              >
                Вернуться к курсу
              </Button>
            </div>
          </section>

          <aside className={s.summary}>
            <h2 className={s.sectionTitle}>Сумма к оплате</h2>
            <div className={s.summaryList}>
              <div className={s.summaryRow}>
                <span className={s.summaryLabel}>Номер заказа</span>
                <span className={s.summaryValue}>{order.order_number}</span>
              </div>
              <div className={s.summaryRow}>
                <span className={s.summaryLabel}>Курс</span>
                <span className={s.summaryValue}>{order.course_name}</span>
              </div>
              <div className={s.summaryRow}>
                <span className={s.summaryLabel}>Сумма</span>
                <span className={s.summaryValue}>
                  <span className={s.amount}>{formatCurrency(order.amount)}</span>
                </span>
              </div>
            </div>
          </aside>
        </div>
      </div>

      {showSuccess && (
        <>
          <button
            type="button"
            className={s.modalBackdrop}
            aria-label="Закрыть окно успешной оплаты"
            onClick={() => setShowSuccess(false)}
          />
          <div className={s.modal} role="dialog" aria-modal="true" aria-labelledby="payment-sbp-success-title">
            <div className={s.modalIcon}>✓</div>
            <h2 id="payment-sbp-success-title" className={s.modalTitle}>
              Оплата по СБП прошла успешно
            </h2>
            <p className={s.modalText}>
              Чек отправлен на <strong>{order.receipt_email || receiptEmail}</strong>. Теперь вы можете
              вернуться на сайт.
            </p>
            <div className={s.modalActions}>
              <Button
                mode="dark"
                className={s.modalButton}
                onClick={() => navigate(RoutePath.home)}
              >
                На главную
              </Button>
              <Button
                mode="purple"
                className={s.modalButton}
                onClick={() => navigate(generatePath(RoutePath.profileSection, { section: 'enrollments' }))}
              >
                В профиль
              </Button>
            </div>
          </div>
        </>
      )}
    </>
  );
};

export default React.memo(PaymentSbpPage);
