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

export { RegisterGuestHint } from './components/register-guest-hint';

export { loginAction, registerAction, logoutAction } from './actions/auth.action';
export type {
  LoginActionParams,
  RegisterActionParams,
  AuthActionResult,
} from './actions/auth.action';
