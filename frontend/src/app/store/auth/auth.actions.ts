import { createActionGroup, emptyProps, props } from '@ngrx/store';
import {
  LoginRequest,
  RegisterRequest,
  TokenResponse,
  User,
} from '../../core/models/auth.model';

export const AuthActions = createActionGroup({
  source: 'Auth',
  events: {
    'Init Auth': emptyProps(),
    'Init Auth Success': props<{
      user: User;
      accessToken: string;
      refreshToken: string;
    }>(),
    'Init Auth Empty': emptyProps(),
    'Init Auth Failure': emptyProps(),

    Register: props<{ payload: RegisterRequest }>(),
    'Register Success': props<{ user: User }>(),
    'Register Failure': props<{ error: string }>(),

    Login: props<{ payload: LoginRequest; returnUrl?: string | null }>(),
    'Login Success': props<{ tokens: TokenResponse; returnUrl?: string | null }>(),
    'Login Failure': props<{ error: string }>(),

    'Load Current User': props<{ returnUrl?: string | null }>(),
    'Load Current User Success': props<{ user: User; returnUrl?: string | null }>(),
    'Load Current User Failure': props<{ error: string }>(),

    'Update Profile': props<{ fullName: string }>(),
    'Update Profile Success': props<{ user: User }>(),
    'Update Profile Failure': props<{ error: string }>(),

    'Refresh Token': emptyProps(),
    'Refresh Token Success': props<{ tokens: TokenResponse }>(),
    'Refresh Token Failure': props<{ error: string }>(),

    Logout: emptyProps(),
    'Logout Complete': emptyProps(),
    'Session Expired': emptyProps(),
    'Clear Error': emptyProps(),
  },
});
