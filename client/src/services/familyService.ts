import { db, auth } from "./firebase";
import {
    collection,
    addDoc,
    getDocs,
    getDoc,
    doc,
    query,
    where,
    updateDoc,
    deleteDoc,
    setDoc
} from "firebase/firestore";

export interface Family {
    id: string;
    created_by: string;
    name: string;
    created_at: string;
}

export interface FamilyMember {
    id: string;
    family_id: string;
    user_id: string;
    role: "admin" | "member";
    joined_at: string;
    email?: string; // Cache email for easier display
}

export interface FamilyInvitation {
    id: string;
    family_id: string;
    invited_email: string;
    invited_by: string;
    status: "pending" | "accepted" | "rejected";
    created_at: string;
    family?: Family;
}

export const familyService = {
    createFamily: async (name: string) => {
        const user = auth.currentUser;
        if (!user) throw new Error("No authenticated user");

        const familyData = {
            name,
            created_by: user.uid,
            created_at: new Date().toISOString()
        };

        const familyRef = await addDoc(collection(db, "families"), familyData);

        // Add creator as member
        await addDoc(collection(db, "family_members"), {
            family_id: familyRef.id,
            user_id: user.uid,
            role: "admin",
            joined_at: new Date().toISOString(),
            email: user.email
        });

        // Also update a private 'users' doc to store current family for easier lookup
        await setDoc(doc(db, "users", user.uid), {
            family_id: familyRef.id,
            email: user.email
        }, { merge: true });

        return { id: familyRef.id, ...familyData } as Family;
    },

    getMyFamily: async () => {
        const user = auth.currentUser;
        if (!user) throw new Error("No authenticated user");

        const q = query(
            collection(db, "family_members"),
            where("user_id", "==", user.uid)
        );
        const querySnapshot = await getDocs(q);
        if (querySnapshot.empty) return null;

        const memberData = querySnapshot.docs[0].data() as FamilyMember;
        const familyDoc = await getDoc(doc(db, "families", memberData.family_id));

        if (!familyDoc.exists()) return null;

        return {
            id: familyDoc.id,
            ...familyDoc.data(),
            current_user_role: memberData.role
        };
    },

    getFamilyMembers: async (familyId: string) => {
        const q = query(
            collection(db, "family_members"),
            where("family_id", "==", familyId)
        );
        const querySnapshot = await getDocs(q);
        return querySnapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data(),
            auth: { email: doc.data().email || "Family Member" } // Compatibility with existing UI
        }));
    },

    inviteMember: async (familyId: string, email: string, familyName?: string) => {
        const user = auth.currentUser;
        if (!user) throw new Error("No authenticated user");

        const invitationData = {
            family_id: familyId,
            invited_email: email.toLowerCase(),
            invited_by: user.uid,
            status: "pending",
            created_at: new Date().toISOString()
        };

        const docRef = await addDoc(collection(db, "family_invitations"), invitationData);

        // Get inviter's full name from user profile
        let inviterName = "A family member";
        try {
            const userDoc = await getDoc(doc(db, "users", user.uid));
            if (userDoc.exists()) {
                const userData = userDoc.data();
                inviterName = userData.full_name || user.displayName || user.email || "A family member";
            } else {
                inviterName = user.displayName || user.email || "A family member";
            }
        } catch (e) {
            console.warn("Could not fetch inviter profile, using fallback", e);
            inviterName = user.displayName || user.email || "A family member";
        }

        // Call backend to send email
        try {
            const token = await user.getIdToken();
            const BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL || "http://localhost:3000";

            await fetch(`${BACKEND_URL}/api/family/invite`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify({
                    familyName: familyName || "their family",
                    invitedEmail: email.toLowerCase(),
                    inviterName: inviterName
                })
            });
        } catch (e) {
            console.warn("Invitation email failed to send, but invite was created in DB", e);
        }

        return { id: docRef.id, ...invitationData } as FamilyInvitation;
    },

    checkMyInvitations: async () => {
        const user = auth.currentUser;
        if (!user || !user.email) return [];

        const q = query(
            collection(db, "family_invitations"),
            where("invited_email", "==", user.email.toLowerCase()),
            where("status", "==", "pending")
        );
        const querySnapshot = await getDocs(q);

        const invitations = await Promise.all(
            querySnapshot.docs.map(async (d) => {
                const data = d.data();
                const familyDoc = await getDoc(doc(db, "families", data.family_id));
                return {
                    id: d.id,
                    ...data,
                    family: familyDoc.exists() ? { id: familyDoc.id, ...familyDoc.data() } as Family : undefined
                } as FamilyInvitation;
            })
        );

        return invitations;
    },

    respondToInvitation: async (invitationId: string, familyId: string, accept: boolean) => {
        const user = auth.currentUser;
        if (!user) throw new Error("No authenticated user");

        const newStatus = accept ? "accepted" : "rejected";
        await updateDoc(doc(db, "family_invitations", invitationId), { status: newStatus });

        if (accept) {
            await addDoc(collection(db, "family_members"), {
                family_id: familyId,
                user_id: user.uid,
                role: "member",
                joined_at: new Date().toISOString(),
                email: user.email
            });

            // Update user's family_id
            await setDoc(doc(db, "users", user.uid), {
                family_id: familyId,
                email: user.email
            }, { merge: true });
        }
    },

    removeMember: async (familyId: string, userId: string) => {
        const q = query(
            collection(db, "family_members"),
            where("family_id", "==", familyId),
            where("user_id", "==", userId)
        );
        const querySnapshot = await getDocs(q);
        const deletePromises = querySnapshot.docs.map(d => deleteDoc(d.ref));
        await Promise.all(deletePromises);

        // Clear family_id from user doc
        await setDoc(doc(db, "users", userId), {
            family_id: null
        }, { merge: true });
    },

    getPendingInvitationsForAdmin: async (familyId: string) => {
        const q = query(
            collection(db, "family_invitations"),
            where("family_id", "==", familyId),
            where("status", "==", "pending")
        );
        const querySnapshot = await getDocs(q);
        return querySnapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data()
        })) as FamilyInvitation[];
    },

    cancelInvitation: async (invitationId: string) => {
        await deleteDoc(doc(db, "family_invitations", invitationId));
    },

    // ─── Admin: update invitation email ─────────────────────
    updateInvitation: async (invitationId: string, newEmail: string) => {
        await updateDoc(doc(db, "family_invitations", invitationId), {
            invited_email: newEmail.toLowerCase(),
        });
    },

    // ─── Admin: change member role ──────────────────────────
    changeMemberRole: async (familyId: string, memberId: string, newRole: "admin" | "member") => {
        // 1. If promoting to admin, demote the current admin first
        if (newRole === "admin") {
            const adminQuery = query(
                collection(db, "family_members"),
                where("family_id", "==", familyId),
                where("role", "==", "admin")
            );
            const adminSnapshot = await getDocs(adminQuery);
            const demotePromises = adminSnapshot.docs.map(d =>
                updateDoc(d.ref, { role: "member" })
            );
            await Promise.all(demotePromises);
        }

        // 2. Update the target member's role
        // memberId here is the doc ID of the family_members document
        await updateDoc(doc(db, "family_members", memberId), {
            role: newRole,
        });
    },

    // ─── Leave family (for non-admin members) ───────────────
    leaveFamily: async (familyId: string) => {
        const user = auth.currentUser;
        if (!user) throw new Error("No authenticated user");

        const q = query(
            collection(db, "family_members"),
            where("family_id", "==", familyId),
            where("user_id", "==", user.uid)
        );
        const snap = await getDocs(q);
        const deletePromises = snap.docs.map(d => deleteDoc(d.ref));
        await Promise.all(deletePromises);

        // Clear family_id from user doc
        await setDoc(doc(db, "users", user.uid), {
            family_id: null,
        }, { merge: true });
    },

    // ─── Admin: delete the entire family ────────────────────
    deleteFamily: async (familyId: string) => {
        // 1. Delete all members
        const membersQ = query(collection(db, "family_members"), where("family_id", "==", familyId));
        const membersSnap = await getDocs(membersQ);
        for (const memberDoc of membersSnap.docs) {
            const userId = memberDoc.data().user_id;
            // Clear family_id from each user
            await setDoc(doc(db, "users", userId), { family_id: null }, { merge: true });
            await deleteDoc(memberDoc.ref);
        }

        // 2. Delete all invitations
        const invitesQ = query(collection(db, "family_invitations"), where("family_id", "==", familyId));
        const invitesSnap = await getDocs(invitesQ);
        for (const inviteDoc of invitesSnap.docs) {
            await deleteDoc(inviteDoc.ref);
        }

        // 3. Delete the family document
        await deleteDoc(doc(db, "families", familyId));
    },
};
