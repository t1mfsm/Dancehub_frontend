import cn from 'classnames';
import * as React from 'react';
import { generatePath, useNavigate, useParams } from 'react-router-dom';

import { Button, ScreenSpinner } from 'components/common';
import { ENDPOINTS } from 'config/api';
import { RoutePath } from 'config/router/paths';
import type { PayByCardPayloadServer, PaymentOrderResponseServer } from 'entities/payment';
import type { ErrorResponse } from 'store/globals/api/types';
import { useRootStore } from 'store/globals/root';

import s from './PaymentPage.module.scss';
import { buildCoursePath, buildQrImageUrl, buildSbpUrl, formatCurrency, formatTimer, getTimeLeftMs, isValidEmail } from './paymentShared';

type PaymentMethod = 'card' | 'sbp';

type CardFormState = {
  cardNumber: string;
  cardholderName: string;
  expiry: string;
  cvv: string;
};

type CardFormErrors = Partial<Record<keyof CardFormState | 'receiptEmail', string>>;

const PaymentPage: React.FC = () => {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const rootStore = useRootStore();

  const [data, setData] = React.useState<PaymentOrderResponseServer | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [submitting, setSubmitting] = React.useState(false);
  const [method, setMethod] = React.useState<PaymentMethod>('card');
  const [receiptEmail, setReceiptEmail] = React.useState('');
  const [cardForm, setCardForm] = React.useState<CardFormState>({
    cardNumber: '',
    cardholderName: '',
    expiry: '',
    cvv: '',
  });
  const [errors, setErrors] = React.useState<CardFormErrors>({});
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

  const sbpUrl = React.useMemo(
    () => (token ? buildSbpUrl(token, receiptEmail) : ''),
    [receiptEmail, token]
  );
  const qrImageUrl = React.useMemo(
    () => (sbpUrl && isValidEmail(receiptEmail) ? buildQrImageUrl(sbpUrl) : ''),
    [receiptEmail, sbpUrl]
  );

  const validateCardForm = React.useCallback((): boolean => {
    const nextErrors: CardFormErrors = {};
    const trimmedEmail = receiptEmail.trim();

    if (!isValidEmail(trimmedEmail)) {
      nextErrors.receiptEmail = 'Введите корректный email для отправки чека.';
    }

    const digits = cardForm.cardNumber.replace(/\D/g, '');
    if (digits.length < 16 || digits.length > 19) {
      nextErrors.cardNumber = 'Введите корректный номер карты.';
    }

    if (cardForm.cardholderName.trim().length < 2) {
      nextErrors.cardholderName = 'Укажите имя держателя карты.';
    }

    if (!/^\d{2}\/\d{2}$/.test(cardForm.expiry)) {
      nextErrors.expiry = 'Используйте формат MM/YY.';
    } else {
      const month = Number(cardForm.expiry.slice(0, 2));
      if (month < 1 || month > 12) {
        nextErrors.expiry = 'Месяц должен быть от 01 до 12.';
      }
    }

    if (!/^\d{3,4}$/.test(cardForm.cvv)) {
      nextErrors.cvv = 'CVV должен состоять из 3 или 4 цифр.';
    }

    setErrors(nextErrors);

    return Object.keys(nextErrors).length === 0;
  }, [cardForm, receiptEmail]);

  const handleCardPay = React.useCallback(async () => {
    if (!token || !validateCardForm()) {
      return;
    }

    setSubmitting(true);
    const payload: PayByCardPayloadServer = {
      receipt_email: receiptEmail.trim(),
      card_number: cardForm.cardNumber,
      cardholder_name: cardForm.cardholderName.trim(),
      expiry: cardForm.expiry,
      cvv: cardForm.cvv,
    };

    const response = await rootStore.apiStore
      .createExtendedRequest<PaymentOrderResponseServer, ErrorResponse>({
        ...ENDPOINTS.payments.payCard(token),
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
  }, [cardForm, receiptEmail, rootStore, token, validateCardForm]);

  const handleCancelReservation = React.useCallback(async () => {
    if (!order) {
      return;
    }

    const response = await rootStore.apiStore
      .createExtendedRequest<void, ErrorResponse>({
        ...ENDPOINTS.courses.enroll(order.course_id, 'DELETE'),
        showExpectedError: false,
        showUnexpectedError: true,
      })
      .call();

    if (!response.isError) {
      navigate(buildCoursePath(order.course_id), { replace: true });
    }
  }, [navigate, order, rootStore]);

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
          Бронь автоматически снята. Сейчас вернём вас обратно на страницу курса.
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
              <span className={s.badge}>Оплата курса</span>
              <h1 className={s.title}>{order.course_name}</h1>
              <p className={s.subtitle}>
                Бронь места уже держится за вами 15 минут. Завершите оплату, чтобы запись стала
                активной и курс появился в вашем профиле.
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
            <h2 className={s.sectionTitle}>Способ оплаты</h2>

            <div className={s.emailWrap}>
              <label className={s.label} htmlFor="receiptEmail">
                Email для чека
              </label>
              <input
                id="receiptEmail"
                type="email"
                className={cn(s.input, errors.receiptEmail && s.inputError)}
                placeholder="you@example.com"
                value={receiptEmail}
                onChange={(event) => {
                  setReceiptEmail(event.target.value);
                  setErrors((current) => ({ ...current, receiptEmail: undefined }));
                }}
              />
              {errors.receiptEmail && <span className={s.fieldError}>{errors.receiptEmail}</span>}
            </div>

            <div className={s.methodGrid}>
              <button
                type="button"
                className={cn(s.methodButton, method === 'card' && s.methodButtonActive)}
                onClick={() => setMethod('card')}
              >
                <span className={s.methodTitle}>Банковская карта</span>
                <span className={s.methodText}>
                  Оплата прямо на этой странице с валидацией реквизитов.
                </span>
              </button>
              <button
                type="button"
                className={cn(s.methodButton, method === 'sbp' && s.methodButtonActive)}
                onClick={() => setMethod('sbp')}
              >
                <span className={s.methodTitle}>СБП</span>
                <span className={s.methodText}>
                  Сканируйте QR-код и откройте отдельную страницу оплаты через СБП.
                </span>
              </button>
            </div>

            {method === 'card' ? (
              <>
                <div className={s.formGrid}>
                  <div className={s.formGridWide}>
                    <label className={s.label} htmlFor="cardNumber">
                      Номер карты
                    </label>
                    <input
                      id="cardNumber"
                      type="text"
                      inputMode="numeric"
                      className={cn(s.input, errors.cardNumber && s.inputError)}
                      placeholder="0000 0000 0000 0000"
                      value={cardForm.cardNumber}
                      onChange={(event) => {
                        setCardForm((current) => ({ ...current, cardNumber: event.target.value }));
                        setErrors((current) => ({ ...current, cardNumber: undefined }));
                      }}
                    />
                    {errors.cardNumber && <span className={s.fieldError}>{errors.cardNumber}</span>}
                  </div>
                  <div className={s.formGridWide}>
                    <label className={s.label} htmlFor="cardholderName">
                      Имя держателя
                    </label>
                    <input
                      id="cardholderName"
                      type="text"
                      className={cn(s.input, errors.cardholderName && s.inputError)}
                      placeholder="IVAN IVANOV"
                      value={cardForm.cardholderName}
                      onChange={(event) => {
                        setCardForm((current) => ({ ...current, cardholderName: event.target.value }));
                        setErrors((current) => ({ ...current, cardholderName: undefined }));
                      }}
                    />
                    {errors.cardholderName && (
                      <span className={s.fieldError}>{errors.cardholderName}</span>
                    )}
                  </div>
                  <div>
                    <label className={s.label} htmlFor="expiry">
                      Срок действия
                    </label>
                    <input
                      id="expiry"
                      type="text"
                      className={cn(s.input, errors.expiry && s.inputError)}
                      placeholder="MM/YY"
                      value={cardForm.expiry}
                      onChange={(event) => {
                        setCardForm((current) => ({ ...current, expiry: event.target.value }));
                        setErrors((current) => ({ ...current, expiry: undefined }));
                      }}
                    />
                    {errors.expiry && <span className={s.fieldError}>{errors.expiry}</span>}
                  </div>
                  <div>
                    <label className={s.label} htmlFor="cvv">
                      CVV
                    </label>
                    <input
                      id="cvv"
                      type="password"
                      inputMode="numeric"
                      className={cn(s.input, errors.cvv && s.inputError)}
                      placeholder="123"
                      value={cardForm.cvv}
                      onChange={(event) => {
                        setCardForm((current) => ({ ...current, cvv: event.target.value }));
                        setErrors((current) => ({ ...current, cvv: undefined }));
                      }}
                    />
                    {errors.cvv && <span className={s.fieldError}>{errors.cvv}</span>}
                  </div>
                </div>

                <div className={s.actions}>
                  <Button
                    mode="purple"
                    className={s.actionButton}
                    onClick={handleCardPay}
                    disabled={submitting}
                  >
                    {submitting ? 'Проводим оплату...' : 'Оплатить'}
                  </Button>
                  <Button mode="dark" className={s.actionButton} onClick={handleCancelReservation}>
                    Отменить бронь
                  </Button>
                </div>
              </>
            ) : (
              <div className={s.qrWrap}>
                {!isValidEmail(receiptEmail) ? (
                  <div className={s.emptyState}>
                    <strong>Сначала укажите email для чека</strong>
                    <span className={s.muted}>
                      QR-код сформируется после того, как вы введёте корректный email.
                    </span>
                  </div>
                ) : (
                  <>
                    <div className={s.qrCard}>
                      <img className={s.qrImage} src={qrImageUrl} alt="QR-код для оплаты через СБП" />
                      <p className={s.qrHint}>
                        Сканируйте QR-код, чтобы открыть отдельную страницу оплаты через СБП. В
                        ссылке уже будет сохранён ваш email для отправки чека.
                      </p>
                    </div>
                    <div className={s.actions}>
                      <Button
                        mode="purple"
                        className={s.actionButton}
                        onClick={() => {
                          window.location.href = sbpUrl;
                        }}
                      >
                        Открыть страницу СБП
                      </Button>
                      <Button mode="dark" className={s.actionButton} onClick={handleCancelReservation}>
                        Отменить бронь
                      </Button>
                    </div>
                  </>
                )}
              </div>
            )}
          </section>

          <aside className={s.summary}>
            <h2 className={s.sectionTitle}>Детали заказа</h2>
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
              <div className={s.summaryRow}>
                <span className={s.summaryLabel}>Статус</span>
                <span className={s.summaryValue}>
                  {order.status === 'paid' ? 'Оплачен' : 'Ожидает оплаты'}
                </span>
              </div>
              <div className={s.summaryRow}>
                <span className={s.summaryLabel}>Почта для чека</span>
                <span className={s.summaryValue}>{receiptEmail || 'Ещё не указана'}</span>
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
          <div className={s.modal} role="dialog" aria-modal="true" aria-labelledby="payment-success-title">
            <div className={s.modalIcon}>✓</div>
            <h2 id="payment-success-title" className={s.modalTitle}>
              Оплата прошла успешно
            </h2>
            <p className={s.modalText}>
              Мы активировали запись на курс и отправили чек на <strong>{order.receipt_email || receiptEmail}</strong>.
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

export default React.memo(PaymentPage);
