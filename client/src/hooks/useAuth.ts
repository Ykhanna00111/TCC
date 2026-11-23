import { useQuery } from "@tanstack/react-query";
import type { User } from "@shared/schema";

export type AuthUser = Omit<User, "password">;
export type AuthResponse = AuthUser | null;

export function useAuth() {
  const { data: user, isLoading } = useQuery<AuthResponse>({
    queryKey: ["/api/auth/user"],
    retry: false,
  });

  return {
    user,
    isLoading,
    isAuthenticated: !!user,
  };
}
