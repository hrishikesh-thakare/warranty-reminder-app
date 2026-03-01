import React, { useState } from "react";
import { View, Text, StyleSheet, Alert, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { COLORS, SPACING } from "../constants/theme";
import { Button } from "../components/ui/Button";
import { familyService } from "../services/familyService";

export const JoinFamilyScreen = ({ route, navigation, invitation: propInvitation, onComplete }: any) => {
    const invitation = propInvitation || route?.params?.invitation;
    const [loading, setLoading] = useState(false);

    const handleResponse = async (accept: boolean) => {
        setLoading(true);
        try {
            await familyService.respondToInvitation(invitation.id, invitation.family_id, accept);

            Alert.alert(
                accept ? "Welcome!" : "Invitation Declined",
                accept ? `You have joined ${invitation.families?.name}` : "You have declined the family invitation.",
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
        <SafeAreaView style={styles.container}>
            <View style={styles.content}>
                <Text style={styles.title}>Family Invitation</Text>

                <View style={styles.card}>
                    <Text style={styles.message}>
                        You have been invited to join the family group:
                    </Text>
                    <Text style={styles.familyName}>{invitation.families?.name}</Text>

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
    content: {
        flex: 1,
        padding: SPACING.l,
        justifyContent: "center",
    },
    title: {
        fontSize: 28,
        fontWeight: "bold",
        color: COLORS.text,
        textAlign: "center",
        marginBottom: SPACING.xl,
    },
    card: {
        backgroundColor: COLORS.card,
        padding: SPACING.l,
        borderRadius: 16,
        alignItems: "center",
        marginBottom: SPACING.xl,
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
        elevation: 3,
    },
    message: {
        fontSize: 16,
        color: COLORS.textSecondary,
        textAlign: "center",
        marginBottom: SPACING.m,
    },
    familyName: {
        fontSize: 22,
        fontWeight: "bold",
        color: COLORS.primary,
        textAlign: "center",
        marginBottom: SPACING.m,
    },
    subtext: {
        fontSize: 14,
        color: COLORS.textSecondary,
        textAlign: "center",
    },
    actions: {
        gap: SPACING.m,
    },
    button: {
        width: "100%",
    }
});
