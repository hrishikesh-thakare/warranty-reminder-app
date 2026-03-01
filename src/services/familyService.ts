import { supabase } from "./supabase";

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
}

export interface FamilyInvitation {
    id: string;
    family_id: string;
    invited_email: string;
    invited_by: string;
    status: "pending" | "accepted" | "rejected";
    created_at: string;
    family?: Family; // Joined relation
}

export const familyService = {
    createFamily: async (name: string) => {
        const {
            data: { user },
        } = await supabase.auth.getUser();
        if (!user) throw new Error("No authenticated user");

        // 1. Create the family
        const { data: family, error: familyError } = await supabase
            .from("families")
            .insert([{ name, created_by: user.id }])
            .select()
            .single();

        if (familyError) throw familyError;

        // 2. Add the creator as an admin member
        const { error: memberError } = await supabase
            .from("family_members")
            .insert([
                { family_id: family.id, user_id: user.id, role: "admin" },
            ]);

        if (memberError) {
            // Rollback family creation if member insertion fails
            await supabase.from("families").delete().eq("id", family.id);
            throw memberError;
        }

        return family as Family;
    },

    getMyFamily: async () => {
        const {
            data: { user },
        } = await supabase.auth.getUser();
        if (!user) throw new Error("No authenticated user");

        // Look for a family this user belongs to
        const { data: memberData, error: memberError } = await supabase
            .from("family_members")
            .select("family_id, role")
            .eq("user_id", user.id)
            .limit(1)
            .maybeSingle();

        if (memberError) throw memberError;
        if (!memberData) return null; // User doesn't belong to a family

        // Get the family details
        const { data: familyData, error: familyError } = await supabase
            .from("families")
            .select("*")
            .eq("id", memberData.family_id)
            .single();

        if (familyError) throw familyError;

        return { ...familyData, current_user_role: memberData.role };
    },

    getUserEmail: async (userId: string) => {
        const { data, error } = await supabase
            .rpc('get_user_email', { target_user_id: userId });

        if (error) {
            console.error("Error looking up email:", error);
            return "Family Member";
        }
        return data || "Family Member";
    },

    getFamilyMembers: async (familyId: string) => {
        const { data, error } = await supabase
            .from("family_members")
            .select("*")
            .eq("family_id", familyId);

        if (error) throw error;

        // Fetch emails securely for each member
        const membersWithEmails = await Promise.all(
            data.map(async (member) => {
                const email = await familyService.getUserEmail(member.user_id);
                return { ...member, auth: { email } };
            })
        );

        return membersWithEmails;
    },

    inviteMember: async (familyId: string, email: string) => {
        const {
            data: { user },
        } = await supabase.auth.getUser();
        if (!user) throw new Error("No authenticated user");

        // Check if they are already in the family
        // Check if invite already exists
        // (Handled partially by DB unique constraints, but good to check)

        const { data, error } = await supabase
            .from("family_invitations")
            .insert([
                {
                    family_id: familyId,
                    invited_email: email.toLowerCase(),
                    invited_by: user.id,
                    status: "pending",
                },
            ])
            .select()
            .single();

        if (error) throw error;
        return data as FamilyInvitation;
    },

    getPendingInvitationsForAdmin: async (familyId: string) => {
        const { data, error } = await supabase
            .from("family_invitations")
            .select("*")
            .eq("family_id", familyId)
            .eq("status", "pending");

        if (error) throw error;
        return data as FamilyInvitation[];
    },

    cancelInvitation: async (invitationId: string) => {
        const { error } = await supabase
            .from("family_invitations")
            .delete()
            .eq("id", invitationId);

        if (error) throw error;
    },

    checkMyInvitations: async () => {
        const {
            data: { user },
        } = await supabase.auth.getUser();
        if (!user || !user.email) return [];

        const { data, error } = await supabase
            .from("family_invitations")
            .select("*, families (name, created_by)")
            .eq("invited_email", user.email)
            .eq("status", "pending");

        if (error) throw error;
        return data;
    },

    respondToInvitation: async (invitationId: string, familyId: string, accept: boolean) => {
        const {
            data: { user },
        } = await supabase.auth.getUser();
        if (!user) throw new Error("No authenticated user");

        const newStatus = accept ? "accepted" : "rejected";

        // 1. Update invitation status
        const { error: updateError } = await supabase
            .from("family_invitations")
            .update({ status: newStatus })
            .eq("id", invitationId);

        if (updateError) throw updateError;

        // 2. If accepted, add to family members
        if (accept) {
            const { error: memberError } = await supabase
                .from("family_members")
                .insert([
                    {
                        family_id: familyId,
                        user_id: user.id,
                        role: "member",
                    },
                ]);

            if (memberError) throw memberError;
        }
    },

    removeMember: async (familyId: string, userId: string) => {
        const { error } = await supabase
            .from("family_members")
            .delete()
            .eq("family_id", familyId)
            .eq("user_id", userId);

        if (error) throw error;
    },
};
