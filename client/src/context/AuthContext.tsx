import React, { createContext, useContext, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api, setAuthHeadersState } from '../lib/api';
import { connectSocket, disconnectSocket } from '../lib/socket';

export type Role = 'MAIN_PRESIDENT' | 'WING_PRESIDENT' | 'FLAT_MEMBER';

export interface MembershipInfo {
  _id: string;
  role: Role;
  membershipType?: 'OWNER' | 'TENANT' | 'FAMILY_MEMBER';
  societyId: { _id: string; name: string; code: string; logoUrl?: string } | string;
  wingId?: { _id: string; name: string; code: string } | string;
  flatId?: { _id: string; flatNumber: string; floorNumber: number; flatType: string } | string;
  status: string;
}

export interface UserInfo {
  id?: string;
  _id?: string;
  fullName: string;
  email: string;
  phone: string;
  language: 'en' | 'gu' | 'hi';
}

interface AuthContextValue {
  user: UserInfo | null;
  memberships: MembershipInfo[];
  activeMembership: MembershipInfo | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<MembershipInfo | null>;
  logout: () => Promise<void>;
  switchMembership: (membershipId: string) => void;
  refreshMe: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserInfo | null>(null);
  const [memberships, setMemberships] = useState<MembershipInfo[]>([]);
  const [activeMembership, setActiveMembership] = useState<MembershipInfo | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const { i18n } = useTranslation();

  const applyMembership = (token: string | null, m: MembershipInfo | null) => {
    const sId = m ? (typeof m.societyId === 'string' ? m.societyId : m.societyId._id) : null;
    setAuthHeadersState(token, sId, m?._id || null);
    setActiveMembership(m);
  };

  const refreshMe = async () => {
    try {
      const res = await api.get('/auth/me');
      const data = res.data.data;
      setUser(data.user);
      setMemberships(data.memberships || []);
      const active = data.activeMembership || data.memberships?.[0] || null;
      applyMembership(accessToken, active);
      if (data.user?.language) {
        i18n.changeLanguage(data.user.language);
      }
    } catch {
      setUser(null);
      setMemberships([]);
      applyMembership(null, null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshMe();
    return () => disconnectSocket();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const login = async (email: string, password: string): Promise<MembershipInfo | null> => {
    const res = await api.post('/auth/login', { email, password });
    const { accessToken: token, user: u, memberships: mList } = res.data.data;
    setAccessToken(token);
    setUser(u);
    setMemberships(mList || []);
    const primary = mList?.[0] || null;
    applyMembership(token, primary);
    if (u?.language) i18n.changeLanguage(u.language);
    if (token) connectSocket(token);
    return primary;
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // ignore network error on logout
    }
    disconnectSocket();
    setAccessToken(null);
    setUser(null);
    setMemberships([]);
    applyMembership(null, null);
  };

  const switchMembership = (membershipId: string) => {
    const target = memberships.find((m) => m._id === membershipId);
    if (target) {
      applyMembership(accessToken, target);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        memberships,
        activeMembership,
        loading,
        login,
        logout,
        switchMembership,
        refreshMe,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
