import React, { useState, useEffect, useCallback } from "react";
import {
    View,
    Text,
    StyleSheet,
    FlatList,
    ActivityIndicator,
    Alert,
    ScrollView,
    RefreshControl,
    TouchableOpacity,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { COLORS, SPACING } from "../constants/theme";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Input";
import { familyService, Family, FamilyMember, FamilyInvitation } from "../services/familyService";
import { User, Mail, ShieldAlert, Trash2 } from "lucide-react-native";

export const FamilyDashboardScreen = () => {
    const [family, setFamily] = useState<(Family & { current_user_role: string }) | null>(null);
    const [members, setMembers] = useState<any[]>([]);
    const [invitations, setInvitations] = useState<FamilyInvitation[]>([]);

    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    const [newFamilyName, setNewFamilyName] = useState("");
    const [inviteEmail, setInviteEmail] = useState("");
    const [actionLoading, setActionLoading] = useState(false);

    const loadFamilyData = async (showLoader = true) => {
        if (showLoader) setLoading(true);
        try {
            const myFamily = await familyService.getMyFamily();
            setFamily(myFamily as any);

            if (myFamily) {
                const familyMembers = await familyService.getFamilyMembers(myFamily.id);
                setMembers(familyMembers);

                if (myFamily.current_user_role === "admin") {
                    const pendingInvites = await familyService.getPendingInvitationsForAdmin(myFamily.id);
                    setInvitations(pendingInvites);
                }
            }
        } catch (error: any) {
            Alert.alert("Error", error.message || "Failed to load family data");
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    useEffect(() => {
        loadFamilyData();
    }, []);

    const onRefresh = useCallback(() => {
        setRefreshing(true);
        loadFamilyData(false);
    }, []);

    const handleCreateFamily = async () => {
        if (!newFamilyName.trim()) {
            Alert.alert("Error", "Please enter a family name");
            return;
        }
        setActionLoading(true);
        try {
            await familyService.createFamily(newFamilyName.trim());
            Alert.alert("Success", "Family created successfully!");
            setNewFamilyName("");
            loadFamilyData();
        } catch (error: any) {
            Alert.alert("Error", error.message || "Failed to create family");
        } finally {
            setActionLoading(false);
        }
    };

    const handleInvite = async () => {
        if (!inviteEmail.trim() || !family) {
            Alert.alert("Error", "Please enter an email address");
            return;
        }
        setActionLoading(true);
        try {
            await familyService.inviteMember(family.id, inviteEmail.trim());
            Alert.alert("Success", "Invitation sent!");
            setInviteEmail("");
            loadFamilyData(false);
        } catch (error: any) {
            Alert.alert("Error", error.message || "Failed to send invitation. They may already be invited.");
        } finally {
            setActionLoading(false);
        }
    };

    const handleCancelInvite = async (invitationId: string) => {
        Alert.alert("Cancel Invite", "Are you sure you want to cancel this invitation?", [
            { text: "No", style: "cancel" },
            {
                text: "Yes", style: "destructive", onPress: async () => {
                    try {
                        await familyService.cancelInvitation(invitationId);
                        loadFamilyData(false);
                    } catch (error: any) {
                        Alert.alert("Error", error.message || "Failed to cancel invite");
                    }
                }
            }
        ]);
    };

    const handleRemoveMember = async (userId: string, role: string) => {
        if (role === 'admin') {
            Alert.alert("Error", "Cannot remove an admin account.");
            return;
        }

        Alert.alert("Remove Member", "Are you sure you want to remove this member? They will lose access to shared warranties.", [
            { text: "Cancel", style: "cancel" },
            {
                text: "Remove", style: "destructive", onPress: async () => {
                    try {
                        await familyService.removeMember(family!.id, userId);
                        loadFamilyData(false);
                    } catch (error: any) {
                        Alert.alert("Error", error.message || "Failed to remove member");
                    }
                }
            }
        ]);
    };

    if (loading) {
        return (
            <View style={styles.centerContainer}>
                <ActivityIndicator size="large" color={COLORS.primary} />
            </View>
        );
    }

    // === EMPTY STATE (No Family) ===
    if (!family) {
        return (
            <SafeAreaView style={styles.container}>
                <ScrollView
                    contentContainerStyle={styles.emptyStateContent}
                    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
                >
                    <View style={styles.iconCircle}>
                        <ShieldAlert size={40} color={COLORS.primary} />
                    </View>
                    <Text style={styles.title}>Family Sharing</Text>
                    <Text style={styles.description}>
                        Create a family group to share and manage device warranties tracking together.
                        Members you invite will be able to see your products, and you can see theirs.
                    </Text>

                    <View style={styles.card}>
                        <Input
                            label="Family Name"
                            placeholder="e.g., The Smiths, Tech Household"
                            value={newFamilyName}
                            onChangeText={setNewFamilyName}
                        />
                        <Button
                            title="Create Family Group"
                            onPress={handleCreateFamily}
                            loading={actionLoading}
                        />
                    </View>
                </ScrollView>
            </SafeAreaView>
        );
    }

    const isAdmin = family.current_user_role === "admin";

    // === ACTIVE STATE (Has Family) ===
    return (
        <SafeAreaView style={styles.container}>
            <ScrollView
                contentContainerStyle={styles.content}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
            >
                <Text style={styles.title}>{family.name}</Text>
                <Text style={styles.roleSubtext}>Your Role: {family.current_user_role}</Text>

                {/* Invite Section (Admins Only) */}
                {isAdmin && (
                    <View style={styles.section}>
                        <Text style={styles.sectionTitle}>Invite Member</Text>
                        <View style={styles.inviteRow}>
                            <View style={styles.inviteInputContainer}>
                                <Input
                                    label=""
                                    placeholder="name@example.com"
                                    value={inviteEmail}
                                    onChangeText={setInviteEmail}
                                    autoCapitalize="none"
                                    keyboardType="email-address"
                                />
                            </View>
                            <Button
                                title="Send"
                                onPress={handleInvite}
                                loading={actionLoading}
                                style={styles.inviteButton}
                            />
                        </View>
                    </View>
                )}

                {/* Members List */}
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>Members ({members.length})</Text>
                    {members.map((member) => (
                        <View key={member.id} style={styles.listItem}>
                            <View style={styles.listItemLeft}>
                                <View style={styles.avatar}>
                                    <User size={20} color={COLORS.primary} />
                                </View>
                                <View>
                                    <Text style={styles.listItemEmail}>
                                        {member.auth?.email || "Family Member"}
                                    </Text>
                                    <Text style={styles.listItemSubtext}>
                                        {member.role === 'admin' ? "Admin" : "Member"}
                                    </Text>
                                </View>
                            </View>

                            {isAdmin && member.role !== 'admin' && (
                                <TouchableOpacity
                                    onPress={() => handleRemoveMember(member.user_id, member.role)}
                                    style={styles.actionIconButton}
                                >
                                    <Trash2 size={16} color={COLORS.danger} />
                                </TouchableOpacity>
                            )}
                        </View>
                    ))}
                </View>

                {/* Pending Invitations (Admins Only) */}
                {isAdmin && invitations.length > 0 && (
                    <View style={styles.section}>
                        <Text style={styles.sectionTitle}>Pending Invitations ({invitations.length})</Text>
                        {invitations.map((invite) => (
                            <View key={invite.id} style={styles.listItem}>
                                <View style={styles.listItemLeft}>
                                    <View style={[styles.avatar, { backgroundColor: COLORS.border }]}>
                                        <Mail size={20} color={COLORS.textSecondary} />
                                    </View>
                                    <View>
                                        <Text style={styles.listItemEmail}>{invite.invited_email}</Text>
                                        <Text style={styles.listItemSubtext}>Waiting for response...</Text>
                                    </View>
                                </View>

                                <Button
                                    title="Cancel"
                                    onPress={() => handleCancelInvite(invite.id)}
                                    variant="outline"
                                    style={styles.actionButtonSmall}
                                />
                            </View>
                        ))}
                    </View>
                )}

            </ScrollView>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: COLORS.background,
    },
    centerContainer: {
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
        backgroundColor: COLORS.background,
    },
    emptyStateContent: {
        padding: SPACING.xl,
        justifyContent: "center",
        flexGrow: 1,
    },
    content: {
        padding: SPACING.m,
        paddingBottom: SPACING.xl * 2,
        flexGrow: 1,
    },
    iconCircle: {
        width: 80,
        height: 80,
        borderRadius: 40,
        backgroundColor: COLORS.card,
        justifyContent: "center",
        alignItems: "center",
        alignSelf: "center",
        marginBottom: SPACING.l,
        borderWidth: 1,
        borderColor: COLORS.border,
    },
    title: {
        fontSize: 24,
        fontWeight: "bold",
        color: COLORS.text,
        textAlign: "center",
        marginBottom: 4,
    },
    roleSubtext: {
        fontSize: 14,
        color: COLORS.primary,
        textAlign: "center",
        marginBottom: SPACING.xl,
        textTransform: "capitalize",
        fontWeight: "600",
    },
    description: {
        fontSize: 16,
        color: COLORS.textSecondary,
        textAlign: "center",
        marginBottom: SPACING.xl,
        lineHeight: 22,
    },
    card: {
        backgroundColor: COLORS.card,
        padding: SPACING.l,
        borderRadius: 16,
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
        elevation: 3,
    },
    section: {
        marginBottom: SPACING.xl,
        backgroundColor: COLORS.card,
        padding: SPACING.m,
        borderRadius: 12,
    },
    sectionTitle: {
        fontSize: 18,
        fontWeight: "bold",
        color: COLORS.text,
        marginBottom: SPACING.m,
    },
    inviteRow: {
        flexDirection: "row",
        alignItems: "flex-end", // Align text inputs
        gap: SPACING.s,
    },
    inviteInputContainer: {
        flex: 1,
    },
    inviteButton: {
        marginBottom: 4, // Align with typical input bottom padding
    },
    listItem: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingVertical: SPACING.s,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderColor: COLORS.border,
    },
    listItemLeft: {
        flexDirection: "row",
        alignItems: "center",
    },
    avatar: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: COLORS.background,
        justifyContent: "center",
        alignItems: "center",
        marginRight: SPACING.m,
    },
    listItemEmail: {
        fontSize: 16,
        fontWeight: "500",
        color: COLORS.text,
        marginBottom: 2,
    },
    listItemSubtext: {
        fontSize: 12,
        color: COLORS.textSecondary,
    },
    actionButtonSmall: {
        paddingVertical: 6,
        paddingHorizontal: 12,
        minHeight: undefined,
    },
    actionIconButton: {
        padding: 8,
        minHeight: undefined,
        borderWidth: 0,
    }
});
