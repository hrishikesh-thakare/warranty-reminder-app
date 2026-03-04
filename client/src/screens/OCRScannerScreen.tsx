import React, { useState, useRef, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  Alert,
  ActivityIndicator,
  Animated,
  Platform,
  StatusBar,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
import * as DocumentPicker from "expo-document-picker";
import { readAsStringAsync, EncodingType } from "expo-file-system/legacy";
import {
  Camera,
  ScanLine,
  Image as ImageIcon,
  FileText,
  ChevronRight,
  ChevronLeft,
  CheckCircle,
  RotateCcw,
  Sparkles,
  AlertCircle,
  MapPin,
} from "lucide-react-native";
import { COLORS, SPACING, RADIUS, SHADOW, WEB_MAX_WIDTH } from "../constants/theme";
import { Button } from "../components/ui/Button";
import { ocrService, OCRResult } from "../services/ocrService";

// ─── Animated scanning bar ──────────────────────────────
const ScanningAnimation = () => {
  const translateY = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(translateY, { toValue: 260, duration: 1500, useNativeDriver: true }),
        Animated.timing(translateY, { toValue: 0, duration: 1500, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [translateY]);

  return (
    <View style={scanStyles.wrapper}>
      <Animated.View style={[scanStyles.bar, { transform: [{ translateY }] }]} />
      <View style={scanStyles.overlay}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={scanStyles.text}>Analyzing document...</Text>
        <Text style={scanStyles.subtext}>Uploading to cloud & running AI extraction</Text>
      </View>
    </View>
  );
};

const scanStyles = StyleSheet.create({
  wrapper: { width: "100%", height: 300, borderRadius: RADIUS.l, backgroundColor: COLORS.surface, overflow: "hidden", position: "relative", marginBottom: SPACING.m },
  bar: { position: "absolute", top: 0, left: 0, right: 0, height: 3, backgroundColor: COLORS.primary, borderRadius: 2, zIndex: 2 },
  overlay: { flex: 1, justifyContent: "center", alignItems: "center" },
  text: { fontSize: 16, fontWeight: "700", color: COLORS.text, marginTop: SPACING.m },
  subtext: { fontSize: 13, color: COLORS.textSecondary, marginTop: 4 },
});

// ─── Main Screen ────────────────────────────────────────

export const OCRScannerScreen = ({ navigation }: any) => {
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [result, setResult] = useState<OCRResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  // ─── Image Picking ────────────────────────────────────
  const takePhoto = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== "granted") {
      Alert.alert("Permission Needed", "Camera access is required to scan receipts.");
      return;
    }
    const res = await ImagePicker.launchCameraAsync({ quality: 0.8, base64: false });
    if (!res.canceled && res.assets[0]) {
      resetState();
      setImageUri(res.assets[0].uri);
    }
  };

  const pickFromGallery = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.8,
      base64: false,
    });
    if (!res.canceled && res.assets[0]) {
      resetState();
      setImageUri(res.assets[0].uri);
    }
  };

  const pickDocument = async () => {
    const res = await DocumentPicker.getDocumentAsync({
      type: ["image/*", "application/pdf"],
    });
    if (!res.canceled && res.assets?.[0]) {
      resetState();
      setImageUri(res.assets[0].uri);
    }
  };

  const resetState = () => {
    setResult(null);
    setError(null);
  };

  // ─── OCR Scan (Cloudinary-first) ──────────────────────
  const handleScan = async () => {
    if (!imageUri) return;
    setScanning(true);
    setError(null);
    setResult(null);

    try {
      const isPDF = imageUri.toLowerCase().includes(".pdf");

      let ocrResult: OCRResult;
      if (isPDF) {
        // PDFs: read as base64, send directly to backend
        const base64 = await readAsStringAsync(imageUri, {
          encoding: EncodingType.Base64,
        });
        ocrResult = await ocrService.scanFromBase64(base64, "application/pdf");
      } else {
        // Images: upload to Cloudinary → send URL to backend
        ocrResult = await ocrService.scanFromUri(imageUri);
      }

      setResult(ocrResult);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to process the image. Please try again.";
      setError(message);
    } finally {
      setScanning(false);
    }
  };

  // ─── Use Results → Navigate to AddProduct pre-filled ──
  const handleUseResult = () => {
    if (!result) return;
    navigation.navigate("MainApp", {
      screen: "AddProduct",
      params: {
        prefill: {
          name: result.productName,
          brand: result.brand,
          purchase_date: result.purchaseDate,
          seller_name: result.sellerName,
          total_amount: result.totalAmount,
          invoice_number: result.invoiceNumber,
        },
      },
    });
  };

  // ─── Find Service Centers ─────────────────────────────
  const handleFindServiceCenters = () => {
    if (!result) return;
    navigation.navigate("ServiceCenterMap", {
      brand: result.brand,
      product: result.productName,
    });
  };

  // ─── Field Row ────────────────────────────────────────
  const FieldRow = ({ label, value }: { label: string; value: string }) => {
    if (!value) return null;
    return (
      <View style={styles.fieldRow}>
        <Text style={styles.fieldLabel}>{label}</Text>
        <Text style={styles.fieldValue}>{value}</Text>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.background} />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <ChevronLeft size={24} color={COLORS.text} />
        </TouchableOpacity>
        <View style={styles.headerContent}>
          <Text style={styles.headerTitle}>Smart Scan</Text>
          <Text style={styles.headerSubtitle} numberOfLines={1}>
            Auto-fill details from receipt
          </Text>
        </View>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* ── Capture Options ──────────────────────────── */}
        {!imageUri && !scanning && (
          <>
            <View style={styles.heroCard}>
              <View style={styles.heroIcon}>
                <ScanLine size={48} color={COLORS.primary} />
              </View>
              <Text style={styles.heroTitle}>Scan a Document</Text>
              <Text style={styles.heroText}>
                Take a photo or upload an invoice / warranty card. Our AI will
                extract product details automatically.
              </Text>
            </View>

            <View style={styles.optionsGrid}>
              <TouchableOpacity style={styles.optionCard} onPress={takePhoto}>
                <View style={[styles.optionIcon, { backgroundColor: COLORS.primaryLight }]}>
                  <Camera size={28} color={COLORS.primary} />
                </View>
                <Text style={styles.optionTitle}>Camera</Text>
                <Text style={styles.optionDesc}>Take a photo</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.optionCard} onPress={pickFromGallery}>
                <View style={[styles.optionIcon, { backgroundColor: COLORS.successLight }]}>
                  <ImageIcon size={28} color={COLORS.success} />
                </View>
                <Text style={styles.optionTitle}>Gallery</Text>
                <Text style={styles.optionDesc}>Pick an image</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.optionCard} onPress={pickDocument}>
                <View style={[styles.optionIcon, { backgroundColor: COLORS.warningLight }]}>
                  <FileText size={28} color={COLORS.warning} />
                </View>
                <Text style={styles.optionTitle}>File</Text>
                <Text style={styles.optionDesc}>PDF / Document</Text>
              </TouchableOpacity>
            </View>
          </>
        )}

        {/* ── Scanning Animation ───────────────────────── */}
        {scanning && <ScanningAnimation />}

        {/* ── Preview + Scan ───────────────────────────── */}
        {imageUri && !result && !scanning && (
          <View style={styles.previewSection}>
            <Image source={{ uri: imageUri }} style={styles.previewImage} resizeMode="contain" />

            <View style={styles.previewActions}>
              <TouchableOpacity
                style={styles.changeButton}
                onPress={() => { setImageUri(null); resetState(); }}
              >
                <RotateCcw size={16} color={COLORS.textSecondary} />
                <Text style={styles.changeText}>Change Image</Text>
              </TouchableOpacity>
            </View>

            {error && (
              <View style={styles.errorCard}>
                <AlertCircle size={20} color={COLORS.error} />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}

            <Button
              title="Scan with AI"
              onPress={handleScan}
              icon={<Sparkles size={20} color={COLORS.white} />}
              style={{ marginTop: SPACING.m }}
            />
          </View>
        )}

        {/* ── Results ──────────────────────────────────── */}
        {result && (
          <View style={styles.resultSection}>
            <View style={styles.resultHeader}>
              <CheckCircle size={24} color={COLORS.success} />
              <Text style={styles.resultTitle}>Data Extracted</Text>
            </View>

            <View style={styles.resultCard}>
              <FieldRow label="Product Name" value={result.productName} />
              <FieldRow label="Brand" value={result.brand} />
              <FieldRow label="Purchase Date" value={result.purchaseDate} />
              <FieldRow label="Seller" value={result.sellerName} />
              <FieldRow label="Total Amount" value={result.totalAmount} />
              <FieldRow label="Invoice Number" value={result.invoiceNumber} />

              {!result.productName && !result.brand && !result.purchaseDate && (
                <Text style={styles.noDataText}>
                  Could not extract structured data. Try a clearer image.
                </Text>
              )}
            </View>

            <View style={styles.resultActions}>
              <Button
                title="Use These Details"
                onPress={handleUseResult}
                icon={<ChevronRight size={20} color={COLORS.white} />}
                style={{ flex: 1, marginRight: SPACING.s }}
              />
              <Button
                title="Rescan"
                variant="outline"
                onPress={() => { setResult(null); setError(null); setImageUri(null); }}
                icon={<RotateCcw size={18} color={COLORS.primary} />}
                style={{ flex: 0.6 }}
              />
            </View>

            {/* Find Service Centers button */}
            {result.brand && (
              <Button
                title="Find Service Centers"
                variant="outline"
                onPress={handleFindServiceCenters}
                icon={<MapPin size={18} color={COLORS.primary} />}
                style={{ marginTop: SPACING.m }}
              />
            )}
          </View>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
  );
};

// ─── Styles ───────────────────────────────────────────────
const styles = StyleSheet.create({
  container: {
    flex: 1,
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
  scrollContent: {
    padding: SPACING.l,
    maxWidth: WEB_MAX_WIDTH,
    width: "100%",
    alignSelf: "center",
  },

  // Hero
  heroCard: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.xl,
    padding: SPACING.l,
    alignItems: "center",
    ...SHADOW.md,
    marginBottom: SPACING.l,
  },
  heroIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: COLORS.primaryLight,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: SPACING.m,
  },
  heroTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: COLORS.text,
    marginBottom: SPACING.xs,
  },
  heroText: {
    fontSize: 14,
    color: COLORS.textSecondary,
    textAlign: "center",
    lineHeight: 20,
  },

  // Options Grid
  optionsGrid: {
    flexDirection: "row",
    gap: SPACING.m,
  },
  optionCard: {
    flex: 1,
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.l,
    padding: SPACING.m,
    alignItems: "center",
    ...SHADOW.sm,
  },
  optionIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: SPACING.s,
  },
  optionTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: COLORS.text,
    marginBottom: 2,
  },
  optionDesc: {
    fontSize: 11,
    color: COLORS.textSecondary,
  },

  // Preview
  previewSection: {
    alignItems: "center",
  },
  previewImage: {
    width: "100%",
    height: 300,
    borderRadius: RADIUS.l,
    backgroundColor: COLORS.surface,
    marginBottom: SPACING.m,
  },
  previewActions: {
    flexDirection: "row",
    justifyContent: "center",
    marginBottom: SPACING.s,
  },
  changeButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surface,
  },
  changeText: {
    fontSize: 13,
    fontWeight: "600",
    color: COLORS.textSecondary,
  },

  // Error
  errorCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.s,
    backgroundColor: COLORS.errorLight,
    borderRadius: RADIUS.m,
    padding: SPACING.m,
    marginTop: SPACING.s,
    width: "100%",
  },
  errorText: {
    flex: 1,
    fontSize: 14,
    color: COLORS.error,
    fontWeight: "500",
  },

  // Results
  resultSection: {
    width: "100%",
  },
  resultHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.s,
    marginBottom: SPACING.m,
  },
  resultTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: COLORS.text,
  },
  resultCard: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.l,
    padding: SPACING.m,
    ...SHADOW.sm,
    marginBottom: SPACING.m,
  },
  fieldRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: SPACING.s,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  fieldLabel: {
    fontSize: 13,
    color: COLORS.textSecondary,
    fontWeight: "500",
  },
  fieldValue: {
    fontSize: 14,
    color: COLORS.text,
    fontWeight: "600",
    maxWidth: "60%",
    textAlign: "right",
  },
  noDataText: {
    fontSize: 14,
    color: COLORS.textSecondary,
    fontStyle: "italic",
    textAlign: "center",
    paddingVertical: SPACING.m,
  },
  resultActions: {
    flexDirection: "row",
    gap: SPACING.s,
  },
});
