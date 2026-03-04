import React, { useState, useEffect, useCallback } from "react";
import {
    View,
    Text,
    StyleSheet,
    ActivityIndicator,
    Alert,
    ScrollView,
    RefreshControl,
    TouchableOpacity,
    Modal,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { COLORS, SPACING, RADIUS, SHADOW, WEB_MAX_WIDTH } from "../constants/theme";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Input";
import { familyService, Family, FamilyMember, FamilyInvitation } from "../services/familyService";
import {
    User,
    Mail,
    ShieldAlert,
    Trash2,
    Users,
    Plus,
    X,
    ShieldCheck,
    ChevronLeft,
    UserPlus,
    LogOut,
    Edit,
    XCircle,
    Crown,
} from "lucide-react-native";

export const FamilyDashboardScreen = ({ navigation }: any) => {
    const [family, setFamily] = useState<(Family & { current_user_role: string }) | null>(null);
    const [members, setMembers] = useState<any[]>([]);
    const [invitations, setInvitations] = useState<FamilyInvitation[]>([]);

    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    const [modalVisible, setModalVisible] = useState(false);
    const [familyModalVisible, setFamilyModalVisible] = useState(false);
    const [editInviteModalVisible, setEditInviteModalVisible] = useState(false);
    const [editingInvite, setEditingInvite] = useState<FamilyInvitation | null>(null);
    const [editInviteEmail, setEditInviteEmail] = useState("");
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
            console.error("Family load error:", error);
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
            await loadFamilyData(false);
            setFamilyModalVisible(false);
            setNewFamilyName("");
            Alert.alert("Success", "Family created successfully!");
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
            await familyService.inviteMember(family.id, inviteEmail.trim().toLowerCase(), family.name);
            await loadFamilyData(false);
            setModalVisible(false);
            setInviteEmail("");
            Alert.alert("Success", "Invitation sent!");
        } catch (error: any) {
            Alert.alert("Error", error.message || "Failed to send invitation");
        } finally {
            setActionLoading(false);
        }
    };

    const handleRemoveMember = (memberId: string, name: string) => {
        Alert.alert(
            "Remove Member",
            `Are you sure you want to remove ${name}?`,
            [
                { text: "Cancel", style: "cancel" },
                {
                    text: "Remove",
                    style: "destructive",
                    onPress: async () => {
                        try {
                            await familyService.removeMember(family!.id, memberId);
                            loadFamilyData(false);
                        } catch (error: any) {
                            Alert.alert("Error", error.message);
                        }
                    },
                },
            ]
        );
    };

    // ─── Admin: Edit pending invitation ─────────────────────
    const handleEditInvite = (invite: FamilyInvitation) => {
        setEditingInvite(invite);
        setEditInviteEmail(invite.invited_email);
        setEditInviteModalVisible(true);
    };

    const handleSaveEditInvite = async () => {
        if (!editingInvite || !editInviteEmail.trim()) return;
        setActionLoading(true);
        try {
            await familyService.updateInvitation(editingInvite.id, editInviteEmail.trim());
            await loadFamilyData(false);
            setEditInviteModalVisible(false);
            setEditingInvite(null);
            Alert.alert("Success", "Invitation updated!");
        } catch (error: any) {
            Alert.alert("Error", error.message || "Failed to update invitation");
        } finally {
            setActionLoading(false);
        }
    };

    // ─── Admin: Cancel pending invitation ───────────────────
    const handleCancelInvite = (invite: FamilyInvitation) => {
        Alert.alert(
            "Cancel Invitation",
            `Cancel the invitation to ${invite.invited_email}?`,
            [
                { text: "No", style: "cancel" },
                {
                    text: "Cancel Invite",
                    style: "destructive",
                    onPress: async () => {
                        try {
                            await familyService.cancelInvitation(invite.id);
                            loadFamilyData(false);
                        } catch (error: any) {
                            Alert.alert("Error", error.message);
                        }
                    },
                },
            ]
        );
    };

    // ─── Admin: Toggle member role ──────────────────────────
    const handleToggleRole = (member: any) => {
        const newRole = member.role === "admin" ? "member" : "admin";
        Alert.alert(
            "Change Role",
            `Make ${member.email} a${newRole === "admin" ? "n admin" : " member"}?`,
            [
                { text: "Cancel", style: "cancel" },
                {
                    text: "Confirm",
                    onPress: async () => {
                        try {
                            await familyService.changeMemberRole(family!.id, member.id, newRole);
                            loadFamilyData(false);
                        } catch (error: any) {
                            Alert.alert("Error", error.message);
                        }
                    },
                },
            ]
        );
    };

    // ─── Admin: Delete entire family ────────────────────────
    const handleDeleteFamily = () => {
        Alert.alert(
            "Delete Family",
            "This will remove all members and delete the family group permanently. Are you sure?",
            [
                { text: "Cancel", style: "cancel" },
                {
                    text: "Delete",
                    style: "destructive",
                    onPress: async () => {
                        try {
                            await familyService.deleteFamily(family!.id);
                            setFamily(null);
                            setMembers([]);
                            setInvitations([]);
                        } catch (error: any) {
                            Alert.alert("Error", error.message);
                        }
                    },
                },
            ]
        );
    };

    const handleLeaveFamily = () => {
        if (isAdmin && members.length > 1) {
            // Admin must promote someone else before leaving
            Alert.alert(
                "Cannot Leave",
                "As the admin, you must promote another member to admin first, or delete the family group."
            );
            return;
        }

        if (isAdmin && members.length === 1) {
            // Only member — just delete the family
            handleDeleteFamily();
            return;
        }

        Alert.alert(
            "Leave Family",
            "Are you sure you want to leave this family group?",
            [
                { text: "Cancel", style: "cancel" },
                {
                    text: "Leave",
                    style: "destructive",
                    onPress: async () => {
                        try {
                            await familyService.leaveFamily(family!.id);
                            setFamily(null);
                            setMembers([]);
                            setInvitations([]);
                        } catch (error: any) {
                            Alert.alert("Error", error.message);
                        }
                    },
                },
            ]
        );
    };

    if (loading) {
        return (
            <View style={styles.centerLoading}>
                <ActivityIndicator size="large" color={COLORS.primary} />
            </View>
        );
    }

    // Empty State — No Family
    if (!family) {
        return (
            <SafeAreaView style={styles.container}>
                <View style={styles.emptyState}>
                    <View style={styles.iconCircle}>
                        <Users size={48} color={COLORS.primary} />
                    </View>
                    <Text style={styles.emptyTitle}>No Family Group</Text>
                    <Text style={styles.emptyText}>
                        Create a family group to share warranty documents and manage products together.
                    </Text>
                    <Button
                        title="Create Family Group"
                        onPress={() => setFamilyModalVisible(true)}
                        style={styles.createButton}
                        icon={<Plus size={20} color={COLORS.white} />}
                    />
                    <Text style={styles.emptySubText}>
                        Or ask a family member to invite you via email.
                    </Text>
                </View>

                {/* Create Family Modal */}
                <Modal
                    visible={familyModalVisible}
                    transparent
                    animationType="fade"
                    onRequestClose={() => setFamilyModalVisible(false)}
                >
                    <View style={styles.modalOverlay}>
                        <View style={styles.modalContent}>
                            <Text style={styles.modalTitle}>Create Family</Text>
                            <Input
                                placeholder="Family Name (e.g. The Smiths)"
                                value={newFamilyName}
                                onChangeText={setNewFamilyName}
                                label="Family Name"
                            />
                            <View style={styles.modalActions}>
                                <Button
                                    title="Cancel"
                                    onPress={() => setFamilyModalVisible(false)}
                                    variant="outline"
                                    style={{ flex: 1, marginRight: 8 }}
                                />
                                <Button
                                    title="Create"
                                    onPress={handleCreateFamily}
                                    loading={actionLoading}
                                    style={{ flex: 1 }}
                                />
                            </View>
                        </View>
                    </View>
                </Modal>
            </SafeAreaView>
        );
    }

    const isAdmin = family.current_user_role === "admin";

    return (
        <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
            {/* Header */}
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                    <ChevronLeft size={24} color={COLORS.text} />
                </TouchableOpacity>
                <View style={styles.headerContent}>
                    <Text style={styles.headerTitle}>{family.name}</Text>
                    <Text style={styles.headerSubtitle}>{members.length} Members</Text>
                </View>
                {isAdmin && (
                    <TouchableOpacity
                        style={styles.inviteButtonIcon}
                        onPress={() => setModalVisible(true)}
                    >
                        <UserPlus size={20} color={COLORS.primary} />
                    </TouchableOpacity>
                )}
            </View>

            <ScrollView
                contentContainerStyle={styles.scrollContent}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
            >
                {/* Members Section */}
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>Family Members</Text>
                    <View style={styles.card}>
                        {members.map((member, index) => (
                            <View key={member.id}>
                                <View style={styles.memberRow}>
                                    <View style={styles.memberAvatar}>
                                        <Text style={styles.avatarText}>
                                            {member.email?.charAt(0).toUpperCase()}
                                        </Text>
                                    </View>
                                    <View style={styles.memberInfo}>
                                        <Text style={styles.memberName} numberOfLines={1}>
                                            {member.email}
                                        </Text>
                                        <Text style={styles.memberRole}>
                                            {member.role === "admin" ? "Admin" : "Member"}
                                        </Text>
                                    </View>
                                    {member.role === "admin" && (
                                        <ShieldCheck size={16} color={COLORS.primary} style={{ marginRight: 8 }} />
                                    )}
                                    {isAdmin && member.role !== "admin" && (
                                        <TouchableOpacity
                                            onPress={() => handleToggleRole(member)}
                                            style={styles.actionBtn}
                                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                        >
                                            <Crown size={16} color={COLORS.warning || "#F59E0B"} />
                                        </TouchableOpacity>
                                    )}
                                    {isAdmin && member.role !== "admin" && (
                                        <TouchableOpacity
                                            onPress={() => handleRemoveMember(member.user_id, member.email)}
                                            style={styles.actionBtn}
                                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                        >
                                            <Trash2 size={16} color={COLORS.danger} />
                                        </TouchableOpacity>
                                    )}
                                </View>
                                {index < members.length - 1 && <View style={styles.divider} />}
                            </View>
                        ))}
                    </View>
                </View>

                {/* Invitations Section */}
                {isAdmin && invitations.length > 0 && (
                    <View style={styles.section}>
                        <Text style={styles.sectionTitle}>Pending Invitations</Text>
                        <View style={styles.card}>
                            {invitations.map((invite, index) => (
                                <View key={invite.id}>
                                    <View style={styles.inviteRow}>
                                        <View style={styles.inviteIcon}>
                                            <Mail size={20} color={COLORS.textSecondary} />
                                        </View>
                                        <View style={styles.memberInfo}>
                                            <Text style={styles.memberName}>{invite.invited_email}</Text>
                                            <Text style={styles.memberRole}>Pending...</Text>
                                        </View>
                                        <TouchableOpacity
                                            onPress={() => handleEditInvite(invite)}
                                            style={styles.actionBtn}
                                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                        >
                                            <Edit size={16} color={COLORS.primary} />
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            onPress={() => handleCancelInvite(invite)}
                                            style={styles.actionBtn}
                                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                        >
                                            <XCircle size={16} color={COLORS.danger} />
                                        </TouchableOpacity>
                                    </View>
                                    {index < invitations.length - 1 && <View style={styles.divider} />}
                                </View>
                            ))}
                        </View>
                    </View>
                )}

                {!isAdmin && (
                    <View style={styles.infoBox}>
                        <ShieldAlert size={24} color={COLORS.primary} />
                        <Text style={styles.infoText}>
                            You are a member of this family. Only admins can invite or remove members.
                        </Text>
                    </View>
                )}

                <View style={{ height: 20 }} />

                <Button
                    title="Leave Family"
                    variant="outline"
                    onPress={handleLeaveFamily}
                    style={{ borderColor: COLORS.danger, alignSelf: "center", width: "100%", maxWidth: 300 }}
                    textStyle={{ color: COLORS.danger }}
                    icon={<LogOut size={16} color={COLORS.danger} />}
                />

                {isAdmin && (
                    <Button
                        title="Delete Family"
                        variant="outline"
                        onPress={handleDeleteFamily}
                        style={{ borderColor: COLORS.danger, alignSelf: "center", width: "100%", maxWidth: 300, marginTop: SPACING.s }}
                        textStyle={{ color: COLORS.danger }}
                        icon={<Trash2 size={16} color={COLORS.danger} />}
                    />
                )}
            </ScrollView>

            {/* Invite Modal */}
            <Modal
                visible={modalVisible}
                transparent
                animationType="fade"
                onRequestClose={() => setModalVisible(false)}
            >
                <View style={styles.modalOverlay}>
                    <TouchableOpacity
                        style={StyleSheet.absoluteFill}
                        activeOpacity={1}
                        onPress={() => setModalVisible(false)}
                    />
                    <View style={styles.modalContent}>
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>Invite Member</Text>
                            <TouchableOpacity onPress={() => setModalVisible(false)}>
                                <X size={24} color={COLORS.text} />
                            </TouchableOpacity>
                        </View>
                        <Text style={styles.modalSubtitle}>
                            Enter the email address of the person you want to invite. They must have an account.
                        </Text>
                        <Input
                            placeholder="email@example.com"
                            value={inviteEmail}
                            onChangeText={setInviteEmail}
                            autoCapitalize="none"
                            keyboardType="email-address"
                            label="Email Address"
                        />
                        <Button
                            title="Send Invitation"
                            onPress={handleInvite}
                            loading={actionLoading}
                            style={{ marginTop: SPACING.m }}
                        />
                    </View>
                </View>
            </Modal>

            {/* Edit Invitation Modal */}
            <Modal
                visible={editInviteModalVisible}
                transparent
                animationType="fade"
                onRequestClose={() => setEditInviteModalVisible(false)}
            >
                <View style={styles.modalOverlay}>
                    <TouchableOpacity
                        style={StyleSheet.absoluteFill}
                        activeOpacity={1}
                        onPress={() => setEditInviteModalVisible(false)}
                    />
                    <View style={styles.modalContent}>
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>Edit Invitation</Text>
                            <TouchableOpacity onPress={() => setEditInviteModalVisible(false)}>
                                <X size={24} color={COLORS.text} />
                            </TouchableOpacity>
                        </View>
                        <Text style={styles.modalSubtitle}>
                            Update the email address for this pending invitation.
                        </Text>
                        <Input
                            placeholder="email@example.com"
                            value={editInviteEmail}
                            onChangeText={setEditInviteEmail}
                            autoCapitalize="none"
                            keyboardType="email-address"
                            label="New Email Address"
                        />
                        <Button
                            title="Save Changes"
                            onPress={handleSaveEditInvite}
                            loading={actionLoading}
                            style={{ marginTop: SPACING.m }}
                        />
                    </View>
                </View>
            </Modal>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: COLORS.background,
    },
    centerLoading: {
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
        backgroundColor: COLORS.background,
    },
    header: {
        flexDirection: "row",
        alignItems: "center",
        paddingHorizontal: SPACING.l,
        paddingVertical: SPACING.m,
        borderBottomWidth: 1,
        borderBottomColor: COLORS.border,
        backgroundColor: COLORS.background,
    },
    backBtn: {
        padding: SPACING.s,
        marginLeft: -SPACING.s,
        marginRight: SPACING.s,
    },
    headerContent: {
        flex: 1,
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: "700",
        color: COLORS.text,
    },
    headerSubtitle: {
        fontSize: 13,
        color: COLORS.textSecondary,
        marginTop: 2,
    },
    inviteButtonIcon: {
        padding: SPACING.s,
        backgroundColor: COLORS.primaryLight,
        borderRadius: RADIUS.m,
    },
    scrollContent: {
        padding: SPACING.l,
        maxWidth: WEB_MAX_WIDTH,
        width: "100%",
        alignSelf: "center",
    },
    section: {
        marginBottom: SPACING.xl,
    },
    sectionTitle: {
        fontSize: 15,
        fontWeight: "600",
        color: COLORS.textSecondary,
        marginBottom: SPACING.s,
    },
    card: {
        backgroundColor: COLORS.card,
        borderRadius: RADIUS.l,
        ...SHADOW.sm,
        overflow: "hidden",
    },
    memberRow: {
        flexDirection: "row",
        alignItems: "center",
        padding: SPACING.m,
    },
    memberAvatar: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: COLORS.primary,
        justifyContent: "center",
        alignItems: "center",
        marginRight: SPACING.m,
    },
    avatarText: {
        color: COLORS.white,
        fontWeight: "700",
        fontSize: 18,
    },
    memberInfo: {
        flex: 1,
    },
    memberName: {
        fontSize: 15,
        fontWeight: "600",
        color: COLORS.text,
        marginBottom: 2,
    },
    memberRole: {
        fontSize: 12,
        color: COLORS.textSecondary,
    },
    removeBtn: {
        padding: 8,
    },
    actionBtn: {
        padding: 8,
        marginLeft: 4,
    },
    divider: {
        height: 1,
        backgroundColor: COLORS.surface,
        marginLeft: 68,
    },
    inviteRow: {
        flexDirection: "row",
        alignItems: "center",
        padding: SPACING.m,
    },
    inviteIcon: {
        width: 40,
        height: 40,
        justifyContent: "center",
        alignItems: "center",
        marginRight: SPACING.m,
    },
    emptyState: {
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
        padding: SPACING.xl,
    },
    iconCircle: {
        width: 88,
        height: 88,
        borderRadius: 44,
        backgroundColor: COLORS.primaryLight,
        justifyContent: "center",
        alignItems: "center",
        marginBottom: SPACING.l,
    },
    emptyTitle: {
        fontSize: 22,
        fontWeight: "700",
        color: COLORS.text,
        marginBottom: SPACING.s,
    },
    emptyText: {
        fontSize: 15,
        textAlign: "center",
        color: COLORS.textSecondary,
        marginBottom: SPACING.xl,
        lineHeight: 22,
    },
    createButton: {
        width: "100%",
        maxWidth: 300,
        marginBottom: SPACING.l,
    },
    emptySubText: {
        fontSize: 13,
        color: COLORS.textSecondary,
        textAlign: "center",
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: "rgba(0,0,0,0.4)",
        justifyContent: "center",
        padding: SPACING.m,
    },
    modalContent: {
        backgroundColor: COLORS.card,
        borderRadius: RADIUS.l,
        padding: SPACING.l,
    },
    modalHeader: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        marginBottom: SPACING.m,
    },
    modalTitle: {
        fontSize: 18,
        fontWeight: "700",
        color: COLORS.text,
    },
    modalSubtitle: {
        fontSize: 14,
        color: COLORS.textSecondary,
        marginBottom: SPACING.l,
    },
    modalActions: {
        flexDirection: "row",
        marginTop: SPACING.l,
    },
    infoBox: {
        flexDirection: "row",
        backgroundColor: COLORS.primaryLight,
        padding: SPACING.m,
        borderRadius: RADIUS.m,
        alignItems: "center",
        marginBottom: SPACING.l,
    },
    infoText: {
        flex: 1,
        fontSize: 14,
        color: COLORS.text,
        marginLeft: SPACING.m,
        lineHeight: 20,
    },
});
