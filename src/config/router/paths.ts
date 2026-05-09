export enum RoutePath {
  root = '/',
  error = '/error',
  auth = '/auth',
  authRegister = '/auth/register',
  survey = '/survey',
  home = '/home',
  course = '/course/:id',
  payment = '/payment/:token',
  paymentSbp = '/payment/:token/sbp',
  teacher = '/teacher/:id',
  calendar = '/calendar',
  map = '/map',

  /** Редирект на раздел по умолчанию, см. PROFILE_DEFAULT_PATH */
  profile = '/profile',

  /** Раздел профиля: `/profile/personal`, `/profile/enrollments`, … */
  profileSection = '/profile/:section',
}
