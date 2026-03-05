import { db } from "./firebase";
import { doc, getDoc, setDoc, updateDoc } from "firebase/firestore";
import { UserProfile } from "../types";

export const userService = {
    getUserProfile: async (uid: string): Promise<UserProfile | null> => {
        try {
            const userRef = doc(db, "users", uid);
            const userSnap = await getDoc(userRef);
            if (userSnap.exists()) {
                return userSnap.data() as UserProfile;
            }
            return null;
        } catch (error) {
            console.error("Error fetching user profile:", error);
            throw error;
        }
    },

    updateUserProfile: async (uid: string, data: Partial<UserProfile>): Promise<void> => {
        try {
            const userRef = doc(db, "users", uid);
            const userSnap = await getDoc(userRef);
            if (userSnap.exists()) {
                await updateDoc(userRef, data as any);
            } else {
                await setDoc(userRef, data as any);
            }
        } catch (error) {
            console.error("Error updating user profile:", error);
            throw error;
        }
    },
};
