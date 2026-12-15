'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { checkPermission } from '@/lib/permissions';
import { apiClient } from '@/lib/api';
import { jwtDecode } from 'jwt-decode';
import type { User, Permission, PermissionContext, UserRole, UserUniversity } from '@/lib/types';

interface JWTPayload {
  userId: number;
  email: string;
  firstName: string;
  lastName: string;
  type: UserRole;
  universityId?: number;
  isAdmin?: boolean;
  assignedCourses?: number[];
  permissions?: string; // JSON-serialized array of permission codes from JWT
  exp: number;
  iat: number;
}

export interface LoginResult {
  success: boolean;
  error?: string;
  /** The password was right and the account has MFA: ask for the authenticator code. */
  mfaRequired?: boolean;
  mfaToken?: string;
}

/** Saved while "Entrar como" is active, to come back to the real session. */
const IMPERSONATION_ORIGIN_KEY = 'tutoria_impersonation_origin';

interface ImpersonationOrigin {
  token: string;
  refreshToken: string | null;
  user: User;
}

function readImpersonationOrigin(): ImpersonationOrigin | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(IMPERSONATION_ORIGIN_KEY);
    return raw ? (JSON.parse(raw) as ImpersonationOrigin) : null;
  } catch {
    return null;
  }
}

function restoreImpersonationOrigin(origin: ImpersonationOrigin) {
  localStorage.setItem('tutoria_token', origin.token);
  if (origin.refreshToken) localStorage.setItem('tutoria_refresh_token', origin.refreshToken);
  else localStorage.removeItem('tutoria_refresh_token');
  localStorage.setItem('tutoria_user', JSON.stringify(origin.user));
  localStorage.removeItem(IMPERSONATION_ORIGIN_KEY);
  apiClient.setToken(origin.token);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- /me payload is loosely typed across API versions
function toUser(userData: any): User {
  return {
    id: userData.userId,
    username: userData.username,
    email: userData.email,
    firstName: userData.firstName,
    lastName: userData.lastName,
    userType: userData.userType,
    role: userData.userType,
    isActive: userData.isActive !== undefined ? userData.isActive : true,
    universityId: userData.universityId,
    universities: userData.universities || [],
    isAdmin: userData.isAdmin || false,
    governmentId: userData.governmentId,
    externalId: userData.externalId,
    birthdate: userData.birthdate,
    assignedCourses: userData.professorCourseIds || userData.studentCourseIds || [],
    permissions: userData.permissions || [],
    extraPermissions: userData.extraPermissions || [],
    createdAt: userData.createdAt || new Date().toISOString(),
    updatedAt: userData.updatedAt || new Date().toISOString(),
    lastLoginAt: userData.lastLoginAt,
    themePreference: userData.themePreference,
    languagePreference: userData.languagePreference,
    impersonator: userData.impersonator ?? null,
  };
}

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<LoginResult>;
  /** Second step of sign-in for accounts with MFA. */
  verifyMfa: (mfaToken: string, code: string) => Promise<LoginResult>;
  /** "Entrar como": see the dashboard as another staff member (audited, 60 minutes, no refresh). */
  startImpersonation: (userId: number, reason: string) => Promise<void>;
  stopImpersonation: () => Promise<void>;
  logout: () => Promise<void>;
  hasPermission: (action: Permission['action'], resource: Permission['resource'], context?: PermissionContext) => boolean;
  changePassword: (currentPassword: string, newPassword: string) => Promise<{ success: boolean; error?: string }>;
  switchUniversity: (universityId: number) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Initialize auth state from stored token
    const initializeAuth = async () => {
      if (typeof window !== 'undefined') {
        const storedUser = localStorage.getItem('tutoria_user');
        const storedToken = localStorage.getItem('tutoria_token');

        if (storedUser && storedToken) {
          try {
            // Verify token is still valid by checking if it's not expired
            const decoded = jwtDecode<JWTPayload>(storedToken);
            const now = Date.now() / 1000;

            if (decoded.exp > now) {
              // Token is still valid, set token in apiClient
              apiClient.setToken(storedToken);

              const parsedUser = JSON.parse(storedUser);

              // Check if user data is missing firstName (old format)
              if (!parsedUser.firstName) {
                console.log('Refreshing user data from /me endpoint...');
                try {
                  // Fetch fresh user data from /me endpoint
                  const userData = await apiClient.getCurrentUser();

                  const user: User = {
                    id: userData.userId,
                    username: userData.username,
                    email: userData.email,
                    firstName: userData.firstName,
                    lastName: userData.lastName,
                    userType: userData.userType,
                    role: userData.userType,
                    isActive: userData.isActive !== undefined ? userData.isActive : true,
                    universityId: userData.universityId,
                    universities: userData.universities || [],
                    isAdmin: userData.isAdmin || false,
                    governmentId: userData.governmentId,
                    externalId: userData.externalId,
                    birthdate: userData.birthdate,
                    assignedCourses: userData.professorCourseIds || userData.studentCourseIds || [],
                    permissions: userData.permissions || [],
                    extraPermissions: userData.extraPermissions || [],
                    createdAt: userData.createdAt || new Date().toISOString(),
                    updatedAt: userData.updatedAt || new Date().toISOString(),
                    lastLoginAt: userData.lastLoginAt,
                    themePreference: userData.themePreference,
                    languagePreference: userData.languagePreference,
                  };

                  localStorage.setItem('tutoria_user', JSON.stringify(user));

                  // Dispatch custom event to notify language provider of user update
                  window.dispatchEvent(new CustomEvent('tutoria_user_updated'));

                  setUser(user);
                } catch (error) {
                  console.error('Failed to refresh user data:', error);
                  // Use old user data as fallback
                  setUser(parsedUser);
                }
              } else {
                // User data has firstName but may be missing permissions - refresh if needed
                if (!parsedUser.permissions || parsedUser.permissions.length === 0) {
                  // First try to parse permissions directly from JWT for instant availability
                  try {
                    if (decoded.permissions) {
                      const jwtPermissions = JSON.parse(decoded.permissions);
                      if (Array.isArray(jwtPermissions) && jwtPermissions.length > 0) {
                        parsedUser.permissions = jwtPermissions;
                      }
                    }
                  } catch {
                    // JWT parsing failed, will try /me
                  }

                  // Then refresh from /me in background for extra permissions
                  try {
                    apiClient.setToken(storedToken);
                    const userData = await apiClient.getCurrentUser();
                    parsedUser.permissions = userData.permissions || parsedUser.permissions || [];
                    parsedUser.extraPermissions = userData.extraPermissions || [];
                    localStorage.setItem('tutoria_user', JSON.stringify(parsedUser));
                  } catch {
                    // /me failed, but JWT permissions are already set above
                  }
                }
                setUser(parsedUser);
              }
            } else if (readImpersonationOrigin()) {
              // The "Entrar como" session ended (no refresh): back to the real account.
              const origin = readImpersonationOrigin()!;
              restoreImpersonationOrigin(origin);
              setUser(origin.user);
            } else {
              // Token expired, clear auth
              localStorage.removeItem('tutoria_user');
              localStorage.removeItem('tutoria_token');
              localStorage.removeItem('tutoria_refresh_token');
              apiClient.clearToken();
            }
          } catch (error) {
            // Invalid token or user data, clear auth
            console.error('Invalid stored auth data:', error);
            localStorage.removeItem('tutoria_user');
            localStorage.removeItem('tutoria_token');
            localStorage.removeItem('tutoria_refresh_token');
            apiClient.clearToken();
          }
        }
      }
      setIsLoading(false);
    };

    initializeAuth();
  }, []);

  /** Stores a new session and loads the full user from /me. */
  const completeSignIn = async (accessToken: string, refreshToken?: string | null): Promise<User> => {
    apiClient.setToken(accessToken);
    const user = toUser(await apiClient.getCurrentUser());
    if (typeof window !== 'undefined') {
      localStorage.setItem('tutoria_user', JSON.stringify(user));
      localStorage.setItem('tutoria_token', accessToken);
      if (refreshToken) localStorage.setItem('tutoria_refresh_token', refreshToken);
      else localStorage.removeItem('tutoria_refresh_token');
      // Notify the language provider of the user update
      window.dispatchEvent(new CustomEvent('tutoria_user_updated'));
    }
    setUser(user);
    return user;
  };

  const login = async (username: string, password: string): Promise<LoginResult> => {
    setIsLoading(true);
    try {
      // Make API call directly since we need to send 'username' not 'email'
      const response = await apiClient.login({ username, password });
      const mfa = response as unknown as { mfaRequired?: boolean; mfaToken?: string };
      if (mfa.mfaRequired && mfa.mfaToken) {
        return { success: false, mfaRequired: true, mfaToken: mfa.mfaToken };
      }

      if (response.accessToken) {
        await completeSignIn(response.accessToken, response.refreshToken);
        return { success: true };
      }

      return {
        success: false,
        error: 'Credenciais inválidas. Tente novamente.'
      };
    } catch (error) {
      console.error('Login error:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Falha no login. Tente novamente.'
      };
    } finally {
      setIsLoading(false);
    }
  };

  const verifyMfa = async (mfaToken: string, code: string): Promise<LoginResult> => {
    try {
      const response = await apiClient.verifyMfaLogin(mfaToken, code);
      if (!response.accessToken) return { success: false };
      await completeSignIn(response.accessToken, response.refreshToken);
      return { success: true };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : undefined };
    }
  };

  const startImpersonation = async (userId: number, reason: string) => {
    if (typeof window === 'undefined' || !user) return;
    const token = localStorage.getItem('tutoria_token');
    if (!token) return;
    const response = await apiClient.startImpersonation(userId, reason);
    // Keep the real session only if we are not already inside one.
    if (!readImpersonationOrigin()) {
      const origin: ImpersonationOrigin = { token, refreshToken: localStorage.getItem('tutoria_refresh_token'), user };
      localStorage.setItem(IMPERSONATION_ORIGIN_KEY, JSON.stringify(origin));
    }
    try {
      await completeSignIn(response.accessToken, null);
    } catch (error) {
      const origin = readImpersonationOrigin();
      if (origin) { restoreImpersonationOrigin(origin); setUser(origin.user); }
      throw error;
    }
    window.location.href = '/dashboard';
  };

  const stopImpersonation = async () => {
    const origin = readImpersonationOrigin();
    try {
      await apiClient.stopImpersonation();
    } catch {
      // The audit "ended" entry is best effort; the session still goes back.
    }
    if (origin) {
      restoreImpersonationOrigin(origin);
      setUser(origin.user);
      window.location.href = '/people?section=team';
    } else {
      await logout();
    }
  };

  const logout = async () => {
    setIsLoading(true);
    try {
      // Clear stored token and user data
      apiClient.clearToken();
      if (typeof window !== 'undefined') {
        localStorage.removeItem('tutoria_user');
        localStorage.removeItem('tutoria_token');
        localStorage.removeItem('tutoria_refresh_token');
        localStorage.removeItem(IMPERSONATION_ORIGIN_KEY);
      }
      setUser(null);

      // Redirect to login page
      if (typeof window !== 'undefined') {
        window.location.href = '/login';
      }
    } finally {
      setIsLoading(false);
    }
  };

  const hasPermission = (
    action: Permission['action'],
    resource: Permission['resource'],
    context?: PermissionContext
  ) => {
    return checkPermission(user, action, resource, context);
  };

  const changePassword = async (currentPassword: string, newPassword: string) => {
    try {
      await apiClient.changePassword(currentPassword, newPassword);
      return { success: true };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Password change failed'
      };
    }
  };

  const switchUniversity = async (universityId: number) => {
    const response = await apiClient.switchUniversity(universityId);

    // Store the new tokens
    if (typeof window !== 'undefined') {
      localStorage.setItem('tutoria_token', response.accessToken);
      localStorage.setItem('tutoria_refresh_token', response.refreshToken);
    }
    apiClient.setToken(response.accessToken);

    // Update the user state with the new active universityId and refreshed universities list
    if (user) {
      const updatedUser: User = {
        ...user,
        universityId,
        universities: response.universities,
      };
      setUser(updatedUser);
      if (typeof window !== 'undefined') {
        localStorage.setItem('tutoria_user', JSON.stringify(updatedUser));
      }
    }

    // Reload the page to refresh all data for the new university context
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  const value: AuthContextType = {
    user,
    isAuthenticated: !!user,
    isLoading,
    login,
    verifyMfa,
    startImpersonation,
    stopImpersonation,
    logout,
    hasPermission,
    changePassword,
    switchUniversity,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}