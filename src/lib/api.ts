import axios from "axios";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

export const api = axios.create({
  baseURL: API_URL,
  headers: { "Content-Type": "application/json" },
});

// Attach access token to every request
api.interceptors.request.use((config) => {
  if (typeof window !== "undefined") {
    const token = localStorage.getItem("accessToken");
    if (token) config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Auto-refresh on 401
api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config;
    if (error.response?.status === 401 && !original._retry) {
      original._retry = true;
      try {
        const refreshToken = localStorage.getItem("refreshToken");
        if (!refreshToken) throw new Error("No refresh token");
        const { data } = await axios.post(`${API_URL}/auth/refresh`, { refreshToken });
        localStorage.setItem("accessToken", data.accessToken);
        original.headers.Authorization = `Bearer ${data.accessToken}`;
        return api(original);
      } catch {
        localStorage.removeItem("accessToken");
        localStorage.removeItem("refreshToken");
        window.location.href = "/auth/login";
      }
    }
    return Promise.reject(error);
  }
);

// Auth
export const authApi = {
  register: (data: { username: string; displayName: string; email: string; password: string }) =>
    api.post("/auth/register", data),
  login: (data: { usernameOrEmail: string; password: string }) =>
    api.post("/auth/login", data),
  me: () => api.get("/auth/me"),
};

export const SPEAKER_LIMIT = 15;
export const COHOST_LIMIT = 3;

// Spaces
export const spacesApi = {
  list: () => api.get("/spaces"),
  get: (id: string) => api.get(`/spaces/${id}`),
  create: (data: { title: string; topic: string; inviteOnly: boolean; recordingEnabled: boolean }) =>
    api.post("/spaces", data),
  join: (id: string) => api.post(`/spaces/${id}/join`),
  leave: (id: string) => api.post(`/spaces/${id}/leave`),
  leaveHard: (id: string) => api.post(`/spaces/${id}/leave-hard`),  // explicit leave, removes role
  end: (id: string) => api.post(`/spaces/${id}/end`),
  getToken: (id: string) => api.post(`/spaces/${id}/token`),
  invite: (id: string, userId: string) => api.post(`/spaces/${id}/invite/${userId}`),
  requestJoin: (id: string) => api.post(`/spaces/${id}/request`),
  approveRequest: (id: string, requestId: string) => api.post(`/spaces/${id}/request/${requestId}/approve`),
  denyRequest: (id: string, requestId: string) => api.post(`/spaces/${id}/request/${requestId}/deny`),
  setRole: (id: string, userId: string, role: string) =>
    api.patch(`/spaces/${id}/participant/${userId}/role`, { role }),
  setMic: (id: string, userId: string, micOn: boolean) =>
    api.patch(`/spaces/${id}/participant/${userId}/mic`, { micOn }),
  toggleHand: (id: string) => api.patch(`/spaces/${id}/hand`),
  requestToSpeak: (id: string) => api.post(`/spaces/${id}/speak-request`),
  cancelSpeakRequest: (id: string) => api.delete(`/spaces/${id}/speak-request`),
  lowerHand: (id: string, targetUserId: string) => api.patch(`/spaces/${id}/participant/${targetUserId}/hand`),
};

// Friends
export const friendsApi = {
  list: () => api.get("/friends"),
  requests: () => api.get("/friends/requests"),
  search: (q: string) => api.get(`/friends/search?q=${encodeURIComponent(q)}`),
  sendRequest: (userId: string) => api.post(`/friends/request/${userId}`),
  accept: (userId: string) => api.post(`/friends/accept/${userId}`),
  decline: (userId: string) => api.post(`/friends/decline/${userId}`),
  remove: (userId: string) => api.delete(`/friends/${userId}`),
};