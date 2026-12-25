/**
 * @file index.ts
 * @description Public API barrel export for the auth feature module.
 *
 * Strict isolation rule: External code must only import from this file.
 */

export { LoginForm } from './components/login-form';
export type { LoginFormProps } from './components/login-form';

export { RegisterForm } from './components/register-form';
export type { RegisterFormProps } from './components/register-form';

export { VerifyEmailForm } from './components/verify-email-form';
export type { VerifyEmailFormProps } from './components/verify-email-form';

export { ForgotPasswordForm } from './components/forgot-password-form';

// The parts the account page builds its email and password forms from.
export { FormError, FormSuccess } from './components/form-error';
export { PasswordField } from './components/password-field';
export type { PasswordFieldProps } from './components/password-field';
export { ResendCode } from './components/resend-code';
export type { ResendCodeProps } from './components/resend-code';
export { useIsOnPage } from './hooks/use-is-on-page';
export { useOneAtATime } from './hooks/use-one-at-a-time';
export { useResendTimer } from './hooks/use-resend-timer';
export type { ResendTimer } from './hooks/use-resend-timer';
export { codeProblem } from './lib/auth-form';
export { RESEND_WAIT_SECONDS } from './lib/resend-wait';

export { LeaveAuthLink } from './components/leave-auth-link';

export { loginAction, registerAction } from './actions/auth.action';
export type {
  LoginActionParams,
  RegisterActionParams,
  AuthActionResult,
} from './actions/auth.action';
