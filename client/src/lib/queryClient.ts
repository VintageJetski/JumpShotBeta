import { QueryClient, QueryFunction } from "@tanstack/react-query";

async function throwIfResNotOk(res: Response) {
  if (!res.ok) {
    const text = (await res.text()) || res.statusText;
    throw new Error(`${res.status}: ${text}`);
  }
}

export async function apiRequest(
  method: string,
  url: string,
  data?: unknown | undefined,
): Promise<Response> {
  const res = await fetch(url, {
    method,
    headers: data ? { "Content-Type": "application/json" } : {},
    body: data ? JSON.stringify(data) : undefined,
    credentials: "include",
  });

  await throwIfResNotOk(res);
  return res;
}

type UnauthorizedBehavior = "returnNull" | "throw";
export const getQueryFn: <T>(options: {
  on401: UnauthorizedBehavior;
}) => QueryFunction<T> =
  ({ on401: unauthorizedBehavior }) =>
  async ({ queryKey }) => {
    const res = await fetch(queryKey[0] as string, {
      credentials: "include",
    });

    if (unauthorizedBehavior === "returnNull" && res.status === 401) {
      return null;
    }

    await throwIfResNotOk(res);
    return await res.json();
  };

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      queryFn: getQueryFn({ on401: "throw" }),
      refetchInterval: false,
      refetchOnWindowFocus: false,
      staleTime: Infinity,
      retry: false,
    },
    mutations: {
      retry: false,
    },
  },
});

// ONE-TIME FIX: Clear persisted cache on app load to remove stale PIV data
// This fixes the issue where cached PIV values were calculated with wrong formula weights
// (icfMultiplier=1.0 instead of 0.8, scAdditive=0.0 instead of 0.5)
const CACHE_VERSION = 'v4-all-defaults-fixed';
const cachedVersion = localStorage.getItem('piv-cache-version');
if (cachedVersion !== CACHE_VERSION) {
  console.log('🔄 Clearing stale PIV cache - all formula weight defaults now correct...');
  queryClient.clear();
  localStorage.setItem('piv-cache-version', CACHE_VERSION);
  console.log('✅ Cache cleared, fresh PIV calculations will be used');
}
