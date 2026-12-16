export interface RegisterRequest {
  email: string;
  password: string;
  full_name?: string | null;
  invite_code?: string | null;
}

export interface RegistrationInfoResponse {
  invite_required: boolean;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RefreshRequest {
  refresh_token: string;
}

export interface LogoutRequest {
  refresh_token: string;
}

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
}

export interface MessageResponse {
  message: string;
}

export interface User {
  id: string;
  email: string;
  full_name: string | null;
  is_active: boolean;
  created_at: string;
}

export interface ValidationErrorItem {
  loc: ReadonlyArray<string | number>;
  msg: string;
  type: string;
}

export interface ApiErrorResponse {
  detail?: string | ReadonlyArray<ValidationErrorItem>;
}
