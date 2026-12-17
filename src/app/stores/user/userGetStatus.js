import { create } from "zustand";
import { axiosUser } from "@/shared/lib/api/axiosUser";
import { participantConfig } from "@/shared/lib/api/participant";

export const useUserGetStatus = create((set, get) => ({
    loading: false,
    error: null,
    user: null,
    getStatus   : async (id, code) => {
        try {
            set({ loading: true, error: null });
            const response = await axiosUser.get(`student/status/${code}/${id}`, participantConfig());
            const user = response.data;
            
            set({ user });
        } catch (error) {
            set({ error: `${error.response?.status || ''} ${error.response?.data?.message || error.message}`.trim() });
        } finally {
            set({ loading: false });
        }
    },
    logout: () => {
        set({ user: null });
    }
}));

