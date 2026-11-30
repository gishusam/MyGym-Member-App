import React, { createContext, useContext } from 'react';
import type { MemberGym } from '@/lib/member-api';

type MemberGymContextValue = {
  gym: MemberGym;
  gymCount: number;
  switchGym: () => void;
};

const MemberGymContext = createContext<MemberGymContextValue | null>(null);

export function MemberGymProvider({
  value,
  children,
}: {
  value: MemberGymContextValue;
  children: React.ReactNode;
}) {
  return <MemberGymContext.Provider value={value}>{children}</MemberGymContext.Provider>;
}

export function useMemberGym(): MemberGymContextValue {
  const context = useContext(MemberGymContext);
  if (!context) {
    throw new Error('Member gym context is not available.');
  }
  return context;
}
