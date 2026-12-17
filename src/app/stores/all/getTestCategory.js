import { create } from "zustand";
import { axiosUser } from "../../../shared/lib/api/axiosUser";
import { peekCache } from "../../../shared/lib/api/cache";

export const useTestCategoryStore = create((set, get) => ({
    // Темы с прошлого посещения видны сразу, обновление придёт следом.
    testCategories: peekCache("user", "questions/getCategory") || [],
    loading: false,
    error: null,

    fetchTestCategories: async () => {
        try {
            set({ loading: true, error: null });

            const response = await axiosUser.get("questions/getCategory");
            set({
                testCategories: response.data,
                loading: false
            });
        } catch (error) {
            console.error("Ошибка при получении категорий:", error);
            set({
                // Есть сохранённый список: сбой сети его не прячет.
                error: get().testCategories.length ? null : error.response?.data?.error || "Ошибка сервера",
                loading: false
            });
        }
    }
}));

