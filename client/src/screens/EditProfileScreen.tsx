import React, { useState, useEffect } from "react";
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    Alert,
    KeyboardAvoidingView,
    Platform,
    ActivityIndicator,
    TouchableOpacity,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { auth } from "../services/firebase";
import { userService } from "../services/userService";
import { COLORS, SPACING, RADIUS, SHADOW, WEB_MAX_WIDTH } from "../constants/theme";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Input";
import { ChevronLeft, User, Mail, Phone, MapPin, Navigation } from "lucide-react-native";
import * as Location from "expo-location";
import { UserProfile } from "../types";

export const EditProfileScreen = ({ navigation }: any) => {
    const user = auth.currentUser;
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [fetchingLocation, setFetchingLocation] = useState(false);
    const [profile, setProfile] = useState<Partial<UserProfile>>({
        full_name: user?.displayName || "",
        email: user?.email || "",
        phone_number: "",
        address: "",
    });

    useEffect(() => {
        if (user) {
            loadProfile();
        }
    }, [user]);

    const loadProfile = async () => {
        if (!user) return;
        try {
            const data = await userService.getUserProfile(user.uid);
            if (data) {
                setProfile({
                    full_name: data.full_name || (user?.displayName || ""),
                    email: data.email || (user?.email || ""),
                    phone_number: data.phone_number || "",
                    address: data.address || "",
                });
            }
        } catch (error) {
            console.error("Failed to load profile", error);
        } finally {
            setLoading(false);
        }
    };

    const handleFetchLocation = async () => {
        setFetchingLocation(true);
        try {
            const { status } = await Location.requestForegroundPermissionsAsync();
            if (status !== "granted") {
                Alert.alert("Permission denied", "We need location permission to fetch your address.");
                return;
            }

            const location = await Location.getCurrentPositionAsync({});
            const reverseGeocode = await Location.reverseGeocodeAsync({
                latitude: location.coords.latitude,
                longitude: location.coords.longitude,
            });

            if (reverseGeocode.length > 0) {
                const addr = reverseGeocode[0];
                const addressString = [
                    addr.streetNumber,
                    addr.street,
                    addr.district,
                    addr.city,
                    addr.region,
                    addr.postalCode,
                    addr.country,
                ]
                    .filter(Boolean)
                    .join(", ");

                setProfile((prev) => ({ ...prev, address: addressString }));
            }
        } catch (error) {
            console.error("Error fetching location", error);
            Alert.alert("Error", "Could not fetch your location. Please enter it manually.");
        } finally {
            setFetchingLocation(false);
        }
    };

    const handleSave = async () => {
        if (!user) return;
        if (!profile.full_name?.trim()) {
            Alert.alert("Error", "Name is required");
            return;
        }

        setSaving(true);
        try {
            await userService.updateUserProfile(user.uid, {
                ...profile,
                uid: user.uid,
                email: user.email || "",
            });
            Alert.alert("Success", "Profile updated successfully");
            navigation.goBack();
        } catch (error: any) {
            Alert.alert("Error", error.message || "Failed to update profile");
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <View style={styles.centerLoading}>
                <ActivityIndicator size="large" color={COLORS.primary} />
            </View>
        );
    }

    return (
        <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
            <KeyboardAvoidingView
                behavior={Platform.OS === "ios" ? "padding" : "height"}
                style={{ flex: 1 }}
            >
                <View style={styles.header}>
                    <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                        <ChevronLeft size={24} color={COLORS.text} />
                    </TouchableOpacity>
                    <Text style={styles.headerTitle}>Edit Profile</Text>
                    <View style={{ width: 40 }} />
                </View>

                <ScrollView contentContainerStyle={styles.scroll}>
                    <View style={styles.avatarSection}>
                        <View style={styles.avatar}>
                            <User size={36} color={COLORS.primary} />
                        </View>
                        <Text style={styles.avatarHint}>Your profile information will be used to auto-fill warranty claim emails.</Text>
                    </View>

                    <View style={styles.form}>
                        <Input
                            label="Full Name"
                            placeholder="Enter your full name"
                            value={profile.full_name}
                            onChangeText={(text) => setProfile({ ...profile, full_name: text })}
                            icon={<User size={18} color={COLORS.textTertiary} />}
                        />

                        <Input
                            label="Email Address"
                            placeholder="Enter your email"
                            value={profile.email}
                            editable={false}
                            icon={<Mail size={18} color={COLORS.textTertiary} />}
                        />

                        <Input
                            label="Phone Number"
                            placeholder="+1234567890"
                            value={profile.phone_number}
                            onChangeText={(text) => setProfile({ ...profile, phone_number: text })}
                            keyboardType="phone-pad"
                            icon={<Phone size={18} color={COLORS.textTertiary} />}
                        />

                        <View style={styles.addressHeader}>
                            <Text style={styles.labelOverride}>Current Address (Optional)</Text>
                            <TouchableOpacity
                                style={styles.fetchButton}
                                onPress={handleFetchLocation}
                                disabled={fetchingLocation}
                            >
                                {fetchingLocation ? (
                                    <ActivityIndicator size="small" color={COLORS.primary} />
                                ) : (
                                    <>
                                        <Navigation size={14} color={COLORS.primary} />
                                        <Text style={styles.fetchText}>Auto-fetch</Text>
                                    </>
                                )}
                            </TouchableOpacity>
                        </View>
                        <Input
                            placeholder="Enter your address for claims"
                            value={profile.address}
                            onChangeText={(text) => setProfile({ ...profile, address: text })}
                            multiline
                            numberOfLines={3}
                            icon={<MapPin size={18} color={COLORS.textTertiary} />}
                            style={{ minHeight: 80, textAlignVertical: "top" }}
                            containerStyle={{ marginBottom: 0 }}
                        />

                        <View style={styles.infoBox}>
                            <Text style={styles.infoText}>
                                Adding your address helps brands arrange for pickup or send replacement parts more quickly.
                            </Text>
                        </View>

                        <Button
                            title="Save Profile"
                            onPress={handleSave}
                            loading={saving}
                            variant="primary"
                            style={styles.saveButton}
                        />
                    </View>
                </ScrollView>
            </KeyboardAvoidingView>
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
    headerTitle: {
        fontSize: 18,
        fontWeight: "700",
        color: COLORS.text,
    },
    backButton: {
        padding: 8,
        borderRadius: RADIUS.m,
        backgroundColor: COLORS.surface,
    },
    scroll: {
        padding: SPACING.l,
        maxWidth: WEB_MAX_WIDTH,
        width: "100%",
        alignSelf: "center",
    },
    avatarSection: {
        alignItems: "center",
        marginBottom: SPACING.xl,
    },
    avatar: {
        width: 80,
        height: 80,
        borderRadius: RADIUS.full,
        backgroundColor: COLORS.primaryLight,
        justifyContent: "center",
        alignItems: "center",
        marginBottom: SPACING.m,
        ...SHADOW.sm,
    },
    avatarHint: {
        fontSize: 14,
        color: COLORS.textSecondary,
        textAlign: "center",
        paddingHorizontal: SPACING.xl,
    },
    form: {
        gap: SPACING.m,
    },
    saveButton: {
        marginTop: SPACING.l,
    },
    infoBox: {
        backgroundColor: COLORS.surface,
        padding: SPACING.m,
        borderRadius: RADIUS.m,
        marginTop: SPACING.s,
    },
    infoText: {
        fontSize: 12,
        color: COLORS.textSecondary,
        fontStyle: "italic",
        textAlign: "center",
    },
    addressHeader: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        marginBottom: 8,
        paddingHorizontal: 4,
    },
    labelOverride: {
        fontSize: 13,
        fontWeight: "600",
        color: COLORS.textSecondary,
    },
    fetchButton: {
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        paddingVertical: 4,
        paddingHorizontal: 8,
        borderRadius: RADIUS.s,
        backgroundColor: COLORS.primaryLight,
    },
    fetchText: {
        fontSize: 12,
        fontWeight: "600",
        color: COLORS.primary,
    },
});
