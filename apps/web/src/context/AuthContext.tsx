import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  apiRequest,
  getStoredTokens,
  setStoredTokens,
} from '../lib/api-client';
import {
  AuthProvidersResponse,
  AuthSessionResponse,
  CurrencyCode,
  MeResponse,
  UserProfile,
} from '../types/api';

interface AuthContextValue {
  user: UserProfile | null;
  isLoading: boolean;
  providers: AuthProvidersResponse;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (params: {
    email: string;
    password: string;
    displayName?: string;
    phone?: string;
    preferredCurrency?: CurrencyCode;
  }) => Promise<AuthSessionResponse>;
  startGoogleLogin: (redirectTo?: string) => Promise<void>;
  setSessionTokens: (accessToken: string, refreshToken: string | null) => Promise<void>;
  refreshProfile: () => Promise<void>;
  logout: () => void;
}

const DEFAULT_PROVIDERS: AuthProvidersResponse = {
  email: { enabled: true, status: 'active' },
  google: { enabled: true, status: 'active' },
  kingschat: {
    enabled: false,
    status: 'coming_soon',
    message: 'Login with KingsChat is coming soon.',
  },
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [providers, setProviders] =
    useState<AuthProvidersResponse>(DEFAULT_PROVIDERS);

  const refreshProfile = useCallback(async () => {
    const { accessToken } = getStoredTokens();
    if (!accessToken) {
      setUser(null);
      return;
    }
    try {
      const me = await apiRequest<MeResponse>('/auth/me');
      setUser(me.profile);
    } catch {
      setStoredTokens(null, null);
      setUser(null);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const prov = await apiRequest<AuthProvidersResponse>('/auth/providers', {
          auth: false,
        });
        if (active) setProviders(prov);
      } catch {
        // Keep safe default providers if API is temporarily offline
      }
      await refreshProfile();
      if (active) setIsLoading(false);
    })();

    return () => {
      active = false;
    };
  }, [refreshProfile]);

  const loginWithEmail = useCallback(async (email: string, password: string) => {
    const session = await apiRequest<AuthSessionResponse>('/auth/login', {
      method: 'POST',
      auth: false,
      body: { email, password },
    });
    setStoredTokens(session.accessToken, session.refreshToken);
    setUser(session.user);
  }, []);

  const signUpWithEmail = useCallback(
    async (params: {
      email: string;
      password: string;
      displayName?: string;
      phone?: string;
      preferredCurrency?: CurrencyCode;
    }) => {
      const session = await apiRequest<AuthSessionResponse>('/auth/signup', {
        method: 'POST',
        auth: false,
        body: params,
      });
      if (session.accessToken) {
        setStoredTokens(session.accessToken, session.refreshToken);
        setUser(session.user);
      }
      return session;
    },
    [],
  );

  const startGoogleLogin = useCallback(async (redirectTo?: string) => {
    const callbackUrl =
      redirectTo || `${window.location.origin}/auth/callback`;
    const res = await apiRequest<{ provider: 'google'; url: string }>(
      '/auth/google',
      {
        method: 'POST',
        auth: false,
        body: { redirectTo: callbackUrl },
      },
    );
    window.location.href = res.url;
  }, []);

  const setSessionTokens = useCallback(
    async (accessToken: string, refreshToken: string | null) => {
      setStoredTokens(accessToken, refreshToken);
      await refreshProfile();
    },
    [refreshProfile],
  );

  const logout = useCallback(() => {
    setStoredTokens(null, null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        providers,
        loginWithEmail,
        signUpWithEmail,
        startGoogleLogin,
        setSessionTokens,
        refreshProfile,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
