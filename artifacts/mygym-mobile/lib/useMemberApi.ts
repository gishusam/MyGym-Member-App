import { useAuth } from '@clerk/expo';
import { memberRequest, withMemberGym } from '@/lib/member-api';
import { useMemberGym } from '@/lib/member-gym-context';

export function useMemberApi() {
  const { getToken } = useAuth();
  const { gym } = useMemberGym();
  return <T,>(path: string, init?: RequestInit) =>
    memberRequest<T>(getToken, withMemberGym(path, gym.id), init);
}
