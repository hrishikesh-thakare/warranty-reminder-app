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
  Dimensions,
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
import {
  COLORS,
  SPACING,
  RADIUS,
  SHADOW,
  WEB_MAX_WIDTH,
} from "../constants/theme";
import { Button } from "../components/ui/Button";
import { ocrService, OCRResult, OCRStage } from "../services/ocrService";

const { height: SCREEN_HEIGHT } = Dimensions.get("window");

// ─── Animated scanning overlay on image ─────────────────
const ScanOverlay = ({
  imageHeight,
  statusText,
  statusHint,
}: {
  imageHeight: number;
  statusText: string;
  statusHint?: string;
}) => {
  const translateY = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(opacity, {
      toValue: 1,
      duration: 300,
      useNativeDriver: true,
    }).start();
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(translateY, {
          toValue: imageHeight - 4,
          duration: 1800,
          useNativeDriver: true,
        }),
        Animated.timing(translateY, {
          toValue: 0,
          duration: 1800,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => {
      loop.stop();
    };
  }, [translateY, opacity, imageHeight]);

  return (
    <Animated.View style={[scanStyles.overlay, { opacity }]}>
      <Animated.View
        style={[scanStyles.bar, { transform: [{ translateY }] }]}
      />
      <View style={scanStyles.dimOverlay} />
      <View style={scanStyles.labelContainer}>
        <ActivityIndicator size="small" color={COLORS.white} />
        <View>
          <Text style={scanStyles.text}>{statusText}</Text>
          {!!statusHint && <Text style={scanStyles.subtext}>{statusHint}</Text>}
        </View>
      </View>
    </Animated.View>
  );
};

const scanStyles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: RADIUS.l,
    overflow: "hidden",
    zIndex: 5,
  },
  bar: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 3,
    backgroundColor: COLORS.primary,
    zIndex: 6,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 8,
    elevation: 4,
  },
  dimOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.25)",
    borderRadius: RADIUS.l,
  },
  labelContainer: {
    position: "absolute",
    bottom: 24,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "rgba(0,0,0,0.6)",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: RADIUS.full,
  },
  text: { fontSize: 14, fontWeight: "700", color: COLORS.white },
  subtext: { fontSize: 12, color: "rgba(255,255,255,0.85)", marginTop: 2 },
});

// ─── Main Screen ────────────────────────────────────────

export const OCRScannerScreen = ({ navigation }: any) => {
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [isPDF, setIsPDF] = useState(false);
  const [pdfName, setPdfName] = useState<string>("");
  const [scanning, setScanning] = useState(false);
  const [scanStatus, setScanStatus] = useState("Uploading...");
  const [scanHint, setScanHint] = useState("Please wait");
  const [result, setResult] = useState<OCRResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isPdfAsset = (asset: DocumentPicker.DocumentPickerAsset) => {
    const mime = (asset.mimeType || "").toLowerCase();
    const uri = (asset.uri || "").toLowerCase();
    const name = (asset.name || "").toLowerCase();
    return (
      mime.includes("pdf") ||
      name.endsWith(".pdf") ||
      uri.endsWith(".pdf") ||
      uri.includes(".pdf?")
    );
  };

  // ─── Image Picking ────────────────────────────────────
  const takePhoto = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== "granted") {
      Alert.alert(
        "Permission Needed",
        "Camera access is required to scan receipts.",
      );
      return;
    }
    const res = await ImagePicker.launchCameraAsync({
      quality: 0.8,
      base64: false,
    });
    if (!res.canceled && res.assets[0]) {
      resetState();
      setIsPDF(false);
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
      setIsPDF(false);
      setImageUri(res.assets[0].uri);
    }
  };

  const pickDocument = async () => {
    const res = await DocumentPicker.getDocumentAsync({
      type: ["image/*", "application/pdf"],
    });
    if (!res.canceled && res.assets?.[0]) {
      const asset = res.assets[0];
      resetState();
      const pdf = isPdfAsset(asset);
      setIsPDF(pdf);
      setPdfName(pdf ? asset.name || "Document.pdf" : "");
      setImageUri(asset.uri);
    }
  };

  const resetState = () => {
    setResult(null);
    setError(null);
    setIsPDF(false);
    setPdfName("");
    setScanStatus("Uploading...");
    setScanHint("Please wait");
  };

  // ─── OCR Scan (Cloudinary-first) ──────────────────────
  const handleScan = async () => {
    if (!imageUri) return;
    setScanning(true);
    setError(null);
    setResult(null);
    setScanStatus("Uploading...");
    setScanHint("Sending document securely");

    const applyStage = (stage: OCRStage) => {
      if (stage === "uploading") {
        setScanStatus("Uploading...");
        setScanHint("Sending document securely");
      } else {
        setScanStatus("Scanning...");
        setScanHint("Extracting details with AI");
      }
    };

    try {
      const isDocumentPDF = isPDF || imageUri.toLowerCase().includes(".pdf");

      let ocrResult: OCRResult;
      if (isDocumentPDF) {
        // PDFs: read as base64, send directly to backend
        setScanStatus("Uploading...");
        setScanHint("Preparing PDF for scan");
        const base64 = await readAsStringAsync(imageUri, {
          encoding: EncodingType.Base64,
        });

        ocrResult = await ocrService.scanFromBase64(
          base64,
          "application/pdf",
          applyStage,
        );
      } else {
        // Images: upload to Cloudinary → send URL to backend
        ocrResult = await ocrService.scanFromUri(imageUri, applyStage);
      }

      setResult(ocrResult);
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : "Failed to process the image. Please try again.";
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
    <SafeAreaView style={styles.container} edges={["left", "right"]}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.background} />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backBtn}
        >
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

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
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
                <View
                  style={[
                    styles.optionIcon,
                    { backgroundColor: COLORS.primaryLight },
                  ]}
                >
                  <Camera size={28} color={COLORS.primary} />
                </View>
                <Text style={styles.optionTitle}>Camera</Text>
                <Text style={styles.optionDesc}>Take a photo</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.optionCard}
                onPress={pickFromGallery}
              >
                <View
                  style={[
                    styles.optionIcon,
                    { backgroundColor: COLORS.successLight },
                  ]}
                >
                  <ImageIcon size={28} color={COLORS.success} />
                </View>
                <Text style={styles.optionTitle}>Gallery</Text>
                <Text style={styles.optionDesc}>Pick an image</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.optionCard}
                onPress={pickDocument}
              >
                <View
                  style={[
                    styles.optionIcon,
                    { backgroundColor: COLORS.warningLight },
                  ]}
                >
                  <FileText size={28} color={COLORS.warning} />
                </View>
                <Text style={styles.optionTitle}>File</Text>
                <Text style={styles.optionDesc}>PDF / Document</Text>
              </TouchableOpacity>
            </View>
          </>
        )}

        {/* ── Preview + Scan ───────────────────────────── */}
        {imageUri && !result && (
          <View style={styles.previewSection}>
            <View style={styles.imageContainer}>
              {isPDF ? (
                <View style={styles.pdfPreview}>
                  <View style={styles.pdfIconCircle}>
                    <FileText size={48} color={COLORS.primary} />
                  </View>
                  <Text style={styles.pdfTitle} numberOfLines={2}>
                    {pdfName}
                  </Text>
                  <Text style={styles.pdfSubtext}>PDF Document</Text>
                </View>
              ) : (
                <Image
                  source={{ uri: imageUri }}
                  style={styles.previewImage}
                  resizeMode="contain"
                />
              )}

              {/* Change Image – top-left overlay */}
              {!scanning && (
                <TouchableOpacity
                  style={styles.changeButton}
                  onPress={() => {
                    setImageUri(null);
                    resetState();
                  }}
                >
                  <RotateCcw size={14} color={COLORS.white} />
                  <Text style={styles.changeText}>Change</Text>
                </TouchableOpacity>
              )}

              {/* Scan animation overlay */}
              {scanning && (
                <ScanOverlay
                  imageHeight={SCREEN_HEIGHT * 0.72}
                  statusText={scanStatus}
                  statusHint={scanHint}
                />
              )}
            </View>

            {error && (
              <View style={styles.errorCard}>
                <AlertCircle size={20} color={COLORS.error} />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}

            {!scanning && (
              <Button
                title="Scan with AI"
                onPress={handleScan}
                icon={<Sparkles size={20} color={COLORS.white} />}
                style={{ marginTop: SPACING.m, width: "100%" }}
              />
            )}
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
                onPress={() => {
                  setResult(null);
                  setError(null);
                  setImageUri(null);
                }}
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
    paddingHorizontal: SPACING.m,
    paddingTop: StatusBar.currentHeight
      ? StatusBar.currentHeight + 4
      : SPACING.xl,
    paddingBottom: SPACING.s,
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
    paddingHorizontal: SPACING.m,
    paddingTop: SPACING.s,
    paddingBottom: SPACING.m,
    maxWidth: WEB_MAX_WIDTH,
    width: "100%",
    alignSelf: "center",
    flexGrow: 1,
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
    flex: 1,
    alignItems: "center",
  },
  imageContainer: {
    width: "100%",
    height: SCREEN_HEIGHT * 0.72,
    borderRadius: RADIUS.l,
    backgroundColor: COLORS.surface,
    overflow: "hidden",
    position: "relative",
  },
  previewImage: {
    width: "100%",
    height: "100%",
    borderRadius: RADIUS.l,
  },
  changeButton: {
    position: "absolute",
    top: 12,
    left: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: RADIUS.full,
    backgroundColor: "rgba(0,0,0,0.5)",
    zIndex: 10,
  },
  changeText: {
    fontSize: 12,
    fontWeight: "600",
    color: COLORS.white,
  },

  // PDF Preview
  pdfPreview: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.l,
    padding: SPACING.l,
  },
  pdfIconCircle: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: COLORS.primaryLight,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: SPACING.m,
  },
  pdfTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: COLORS.text,
    textAlign: "center",
    marginBottom: 4,
  },
  pdfSubtext: {
    fontSize: 13,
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
