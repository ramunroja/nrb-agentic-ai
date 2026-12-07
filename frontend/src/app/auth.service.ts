
import {
  Injectable,
  inject,
  PLATFORM_ID
} from '@angular/core';

import {
  HttpClient,
  HttpHeaders
} from '@angular/common/http';

import { isPlatformBrowser } from '@angular/common';
import { Observable } from 'rxjs';

export interface AuthUser {
  id: number;
  fullName: string;
  username: string;
  email: string;
  profileImage: string | null;
  accountStatus: string;
  lastSeen: string | null;
}

export interface AuthResponse {
  success: boolean;
  message: string;
  token: string;
  user: AuthUser;
}

export interface MeResponse {
  success: boolean;
  user: AuthUser;
}

@Injectable({
  providedIn: 'root'
})
export class AuthService {

  private readonly http = inject(HttpClient);
  private readonly platformId = inject(PLATFORM_ID);

  private readonly apiUrl = 'http://localhost:5000/api/auth';

  private get isBrowser(): boolean {
    return isPlatformBrowser(this.platformId);
  }

  // LOGIN
  login(
    identifier: string,
    password: string
  ): Observable<AuthResponse> {

    return this.http.post<AuthResponse>(
      `${this.apiUrl}/login`,
      {
        identifier,
        password
      }
    );
  }

  // REGISTER
  register(
    fullName: string,
    username: string,
    email: string,
    password: string
  ): Observable<AuthResponse> {

    return this.http.post<AuthResponse>(
      `${this.apiUrl}/register`,
      {
        fullName,
        username,
        email,
        password
      }
    );
  }

  // VALIDATE TOKEN AND RESTORE SESSION
  getMe(token: string): Observable<MeResponse> {

    const headers = new HttpHeaders({
      Authorization: `Bearer ${token}`
    });

    return this.http.get<MeResponse>(
      `${this.apiUrl}/me`,
      { headers }
    );
  }

  // SAVE LOGIN SESSION
  saveSession(response: AuthResponse): void {

    if (!this.isBrowser) {
      return;
    }

    try {
      localStorage.setItem(
        'nrb_auth_token',
        response.token
      );

      localStorage.setItem(
        'nrb_auth_user',
        JSON.stringify(response.user)
      );

    } catch (error) {
      console.error(
        'Unable to save login session:',
        error
      );
    }
  }

  // GET STORED TOKEN
  get token(): string | null {

    if (!this.isBrowser) {
      return null;
    }

    try {
      return localStorage.getItem('nrb_auth_token');

    } catch (error) {
      console.error(
        'Unable to read login token:',
        error
      );

      return null;
    }
  }

  // GET STORED USER
  get storedUser(): AuthUser | null {

    if (!this.isBrowser) {
      return null;
    }

    try {
      const user = localStorage.getItem('nrb_auth_user');

      return user
        ? JSON.parse(user) as AuthUser
        : null;

    } catch (error) {
      console.error(
        'Unable to read stored user:',
        error
      );

      return null;
    }
  }

  // CHECK WHETHER A SESSION EXISTS
  get isLoggedIn(): boolean {
    return !!this.token;
  }

  // CLEAR LOGIN SESSION
  clearSession(): void {

    if (!this.isBrowser) {
      return;
    }

    try {
      localStorage.removeItem('nrb_auth_token');
      localStorage.removeItem('nrb_auth_user');

    } catch (error) {
      console.error(
        'Unable to clear login session:',
        error
      );
    }
  }
}
