import { axiosUser } from './../../../shared/lib/api/axiosUser';
import { create } from "zustand";
import Cookies from "js-cookie";

interface userJoinState {
    loading: boolean;
    error: string | null;
    user: any;
    join: (name: string, code: string, requiredCategory?: string, participantKey?: string) => Promise<any>;
    clearError: () => void;
    logout: () => void;
}

export const useUserJoinStore = create<userJoinState>((set, get) => ({
    loading: false,
    error: null,
    user: null,
    clearError: () => set({ error: null }),
    // Имя нужно только в тесте РОП: в остальных сервер берёт имя и почту из аккаунта.
    join: async (name: string, code: string, requiredCategory?: string, participantKey?: string) => {
        try {
            set({ loading: true, error: null });
            const response = await axiosUser.post('/test/join', { name, code, requiredCategory, participantKey });
            const user = response.data;
            Cookies.set("user", user)
            set({ user });
            return user;
        } catch (error) {
            const message = (error as any).response?.data?.error || (error as any).response?.data?.message || (error as Error).message || 'Не удалось подключиться к тесту';
            set({ error: message });
            throw error;
        } finally {
            set({ loading: false });
        }
    },
    logout: () => {
        Cookies.remove("user")
        set({ user: null });
    }
}));

