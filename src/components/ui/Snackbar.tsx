import React, { useEffect, useRef } from "react";
import { Animated, StyleSheet, Text, View, Dimensions } from "react-native";
import { COLORS, SPACING } from "../../constants/theme";

interface SnackbarProps {
    message: string | null;
    onHide: () => void;
    duration?: number;
}

export const Snackbar: React.FC<SnackbarProps> = ({
    message,
    onHide,
    duration = 3000,
}) => {
    const translateY = useRef(new Animated.Value(100)).current;

    useEffect(() => {
        if (message) {
            // Show
            Animated.spring(translateY, {
                toValue: 0,
                useNativeDriver: true,
                friction: 8,
                tension: 40,
            }).start();

            // Hide after duration
            const timer = setTimeout(() => {
                Animated.timing(translateY, {
                    toValue: 100,
                    duration: 300,
                    useNativeDriver: true,
                }).start(() => {
                    onHide();
                });
            }, duration);

            return () => clearTimeout(timer);
        }
    }, [message, duration, onHide, translateY]);

    if (!message) return null;

    return (
        <Animated.View
            style={[
                styles.container,
                {
                    transform: [{ translateY }],
                },
            ]}
        >
            <View style={styles.content}>
                <Text style={styles.text}>{message}</Text>
            </View>
        </Animated.View>
    );
};

const styles = StyleSheet.create({
    container: {
        position: "absolute",
        bottom: 20,
        left: SPACING.m,
        right: SPACING.m,
        zIndex: 1000,
    },
    content: {
        backgroundColor: "#333333",
        paddingVertical: 12,
        paddingHorizontal: 16,
        borderRadius: 8,
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 4.65,
        elevation: 8,
        flexDirection: "row",
        alignItems: "center",
    },
    text: {
        color: COLORS.white,
        fontSize: 14,
        fontWeight: "500",
    },
});
