import React, { useState } from "react";
import { View, Text, StyleSheet, Alert, ActivityIndicator, TouchableOpacity } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { COLORS, SPACING, RADIUS, SHADOW, WEB_MAX_WIDTH } from "../constants/theme";
import { Button } from "../components/ui/Button";
import { familyService } from "../services/familyService";
import { ChevronLeft, X, Users, Compass } from "lucide-react-native";

export const JoinFamilyScreen = ({ route, navigation, invitation: propInvitation, onComplete }: any) => {
    const invitation = propInvitation || route?.params?.invitation;
    const [loading, setLoading] = useState(false);

    const handleResponse = async (accept: boolean) => {
        setLoading(true);
        try {
            await familyService.respondToInvitation(invitation.id, invitation.family_id, accept);

            Alert.alert(
                accept ? "Welcome!" : "Invitation Declined",
                accept ? `You have joined ${invitation.family?.name}` : "You have declined the family invitation.",
                [
                    {
                        text: "OK",
                        onPress: () => {
                            if (onComplete) {
                                onComplete();
                            } else {
                                navigation.replace("MainApp");
                            }
                        }
                    }
                ]
            );
        } catch (error: any) {
            Alert.alert("Error", error.message || "Failed to process invitation");
            setLoading(false);
        }
    };

    return (
        <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                    <ChevronLeft size={24} color={COLORS.text} />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Invitation</Text>
                <View style={{ width: 40 }} />
            </View>

            <View style={styles.content}>
                <View style={styles.iconCircle}>
                    <Users size={48} color={COLORS.primary} />
                </View>
                <Text style={styles.title}>Family Invitation</Text>

                <View style={styles.card}>
                    <Text style={styles.message}>
                        You have been invited to join the family group:
                    </Text>
                    <Text style={styles.familyName}>{invitation.family?.name}</Text>

                    <Text style={styles.subtext}>
                        Joining will allow you to share and manage warranties together.
                    </Text>
                </View>

                <View style={styles.actions}>
                    {loading ? (
                        <ActivityIndicator size="large" color={COLORS.primary} />
                    ) : (
                        <>
                            <Button
                                title="Accept Invitation"
                                onPress={() => handleResponse(true)}
                                style={styles.button}
                            />
                            <Button
                                title="Decline"
                                onPress={() => handleResponse(false)}
                                variant="outline"
                                style={styles.button}
                            />
                        </>
                    )}
                </View>
            </View>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: COLORS.background,
    },
    header: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingHorizontal: SPACING.l,
        paddingVertical: SPACING.m,
        borderBottomWidth: 1,
        borderBottomColor: COLORS.border,
    },
    backBtn: {
        padding: SPACING.s,
        marginLeft: -SPACING.s,
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: "700",
        color: COLORS.text,
    },
    content: {
        flex: 1,
        padding: SPACING.xl,
        justifyContent: "center",
        maxWidth: WEB_MAX_WIDTH,
        width: "100%",
        alignSelf: "center",
    },
    iconCircle: {
        width: 88,
        height: 88,
        borderRadius: 44,
        backgroundColor: COLORS.primaryLight,
        justifyContent: "center",
        alignItems: "center",
        alignSelf: "center",
        marginBottom: SPACING.l,
    },
    title: {
        fontSize: 26,
        fontWeight: "800",
        color: COLORS.text,
        textAlign: "center",
        marginBottom: SPACING.m,
    },
    card: {
        backgroundColor: COLORS.card,
        padding: SPACING.xl,
        borderRadius: RADIUS.xl,
        alignItems: "center",
        marginBottom: SPACING.xxl,
        ...SHADOW.md,
    },
    message: {
        fontSize: 15,
        color: COLORS.textSecondary,
        textAlign: "center",
        marginBottom: SPACING.s,
    },
    familyName: {
        fontSize: 24,
        fontWeight: "800",
        color: COLORS.primary,
        textAlign: "center",
        marginBottom: SPACING.m,
    },
    subtext: {
        fontSize: 14,
        color: COLORS.textSecondary,
        textAlign: "center",
        lineHeight: 20,
    },
    actions: {
        gap: SPACING.m,
    },
    button: {
        width: "100%",
    }
});
