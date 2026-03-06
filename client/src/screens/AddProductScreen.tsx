import React, { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  Platform,
  Alert,
  KeyboardAvoidingView,
  StatusBar,
} from "react-native";
import { useRoute, useFocusEffect } from "@react-navigation/native";
import { SafeAreaView } from "react-native-safe-area-context";
import { COLORS, SPACING, RADIUS, SHADOW, WEB_MAX_WIDTH } from "../constants/theme";
import { Input } from "../components/ui/Input";
import { Button } from "../components/ui/Button";
import { CategoryPicker } from "../components/ui/CategoryPicker";
import DateTimePicker from "@react-native-community/datetimepicker";
import * as ImagePicker from "expo-image-picker";
import * as DocumentPicker from "expo-document-picker";
import {
  Camera,
  Calendar as CalendarIcon,
  FileText,
  UploadCloud,
  X,
  ChevronLeft,
  Image as ImageIcon,
  ScanLine,
} from "lucide-react-native";
import { productService } from "../services/productService";
import { notificationService } from "../services/notificationService";
import { addMonths, format } from "date-fns";

export const AddProductScreen = ({ navigation }: any) => {
  const route = useRoute<any>();

  const [name, setName] = useState("");
  const [brand, setBrand] = useState("");
  const [category, setCategory] = useState("Electronics");
  const [purchaseDate, setPurchaseDate] = useState(new Date());
  const [duration, setDuration] = useState("");
  const [warrantyUnit, setWarrantyUnit] = useState<"months" | "years">("months");
  const [invoiceUri, setInvoiceUri] = useState<string | null>(null);
  const [warrantyCardUri, setWarrantyCardUri] = useState<string | null>(null);


  const [loading, setLoading] = useState(false);
  const [expiryDate, setExpiryDate] = useState(addMonths(new Date(), 12));
  const [years, setYears] = useState("1");
  const [months, setMonths] = useState("0");
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showExpiryPicker, setShowExpiryPicker] = useState(false);

  // Reset form when screen is blurred (e.g. going back or switching tabs)
  useFocusEffect(
    useCallback(() => {
      // Logic for when the screen is focused (optional)
      return () => {
        // This runs when the screen is left
        resetForm();
      };
    }, [])
  );

  // Prefill from OCR scan results
  useEffect(() => {
    const prefill = route.params?.prefill as {
      name?: string;
      brand?: string;
      purchase_date?: string;
      seller_name?: string;
      total_amount?: string;
      invoice_number?: string;
    } | undefined;
    if (prefill) {
      if (prefill.name) setName(prefill.name);
      if (prefill.brand) setBrand(prefill.brand);
      if (prefill.purchase_date) {
        let parsed = new Date(prefill.purchase_date);

        // Fallback for DD/MM/YYYY, DD-MM-YYYY, or DD.MM.YYYY
        if (isNaN(parsed.getTime()) && /^\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4}$/.test(prefill.purchase_date)) {
          const parts = prefill.purchase_date.split(/[\/\-\.]/);
          const day = parseInt(parts[0], 10);
          const month = parseInt(parts[1], 10) - 1;
          let year = parseInt(parts[2], 10);
          if (year < 100) year += 2000;
          parsed = new Date(year, month, day);
        }

        if (!isNaN(parsed.getTime())) {
          setPurchaseDate(parsed);
          // Default to 1 year expiry
          setExpiryDate(addMonths(parsed, 12));
          setYears("1");
          setMonths("0");
        }
      }
      // seller_name, total_amount, invoice_number are informational from OCR;
      // the user fills warranty duration, category, etc. manually
    }
  }, [route.params?.prefill]);

  const handleAttachment = async (
    type: "invoice" | "warranty",
    source: "camera" | "gallery" | "document"
  ) => {
    let uri: string | null = null;

    try {
      if (source === "camera") {
        const { status } = await ImagePicker.requestCameraPermissionsAsync();
        if (status !== "granted") {
          Alert.alert("Permission needed", "Camera access is required.");
          return;
        }
        const result = await ImagePicker.launchCameraAsync({
          allowsEditing: true,
          quality: 0.7,
        });
        if (!result.canceled) uri = result.assets[0].uri;
      } else if (source === "gallery") {
        const result = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ImagePicker.MediaTypeOptions.Images,
          allowsEditing: true,
          quality: 0.7,
        });
        if (!result.canceled) uri = result.assets[0].uri;
      } else {
        const result = await DocumentPicker.getDocumentAsync({
          type: ["application/pdf", "image/*"],
          copyToCacheDirectory: true,
        });
        if (!result.canceled && result.assets && result.assets.length > 0) {
          uri = result.assets[0].uri;
        }
      }

      if (uri) {
        if (type === "invoice") setInvoiceUri(uri);
        else setWarrantyCardUri(uri);
      }
    } catch (error) {
      console.error("Attachment error:", error);
      Alert.alert("Error", "Failed to attach file.");
    }
  };

  const removeAttachment = (type: "invoice" | "warranty") => {
    if (type === "invoice") setInvoiceUri(null);
    else setWarrantyCardUri(null);
  };

  const renderPreview = (uri: string | null, type: "invoice" | "warranty") => {
    if (!uri)
      return (
        <View style={styles.uploadPlaceholder}>
          <UploadCloud size={28} color={COLORS.textTertiary} />
          <Text style={styles.uploadText}>
            {type === "invoice" ? "Invoice" : "Warranty Card"}
          </Text>
          <View style={styles.uploadActions}>
            <TouchableOpacity
              onPress={() => handleAttachment(type, "camera")}
              style={styles.uploadActionBtn}
            >
              <Camera size={18} color={COLORS.primary} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => handleAttachment(type, "gallery")}
              style={styles.uploadActionBtn}
            >
              <ImageIcon size={18} color={COLORS.primary} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => handleAttachment(type, "document")}
              style={styles.uploadActionBtn}
            >
              <FileText size={18} color={COLORS.primary} />
            </TouchableOpacity>
          </View>
        </View>
      );

    const isPDF = uri.toLowerCase().includes("pdf");

    return (
      <View style={{ flex: 1 }}>
        <View style={styles.previewContainer}>
          {isPDF ? (
            <View style={styles.pdfPreview}>
              <FileText size={36} color={COLORS.danger} />
              <Text numberOfLines={1} style={styles.pdfName}>Document.pdf</Text>
            </View>
          ) : (
            <Image source={{ uri }} style={styles.previewImage} resizeMode="cover" />
          )}
          <TouchableOpacity
            style={styles.removeBtn}
            onPress={() => removeAttachment(type)}
            activeOpacity={0.7}
          >
            <X size={16} color={COLORS.white} strokeWidth={2.5} />
          </TouchableOpacity>
        </View>
        <TouchableOpacity
          style={styles.removeTextBtn}
          onPress={() => removeAttachment(type)}
        >
          <Text style={styles.removeText}>Remove {type === "invoice" ? "Invoice" : "Card"}</Text>
        </TouchableOpacity>
      </View>
    );
  };

  const resetForm = () => {
    setName("");
    setBrand("");
    setCategory("Electronics");
    setPurchaseDate(new Date());
    setExpiryDate(addMonths(new Date(), 12));
    setYears("1");
    setMonths("0");
    setDuration("");
    setWarrantyUnit("months");
    setInvoiceUri(null);
    setWarrantyCardUri(null);
  };

  const handleSubmit = async () => {
    if (!name.trim()) {
      Alert.alert("Missing Field", "Please enter a product name.");
      return;
    }

    setLoading(true);
    try {
      let invoiceUrl = "";
      let warrantyCardUrl = "";

      const uploadPromises = [];
      if (invoiceUri) uploadPromises.push(productService.uploadImage(invoiceUri, "invoices"));
      else uploadPromises.push(Promise.resolve(""));

      if (warrantyCardUri) uploadPromises.push(productService.uploadImage(warrantyCardUri, "warranties"));
      else uploadPromises.push(Promise.resolve(""));

      const [invUrl, warUrl] = await Promise.all(uploadPromises);
      invoiceUrl = invUrl;
      warrantyCardUrl = warUrl;

      if (invoiceUrl === "UPLOAD_FAILED" || warrantyCardUrl === "UPLOAD_FAILED") {
        throw new Error("Failed to upload documents. Please check your connection.");
      }

      const y = parseInt(years, 10) || 0;
      const m = parseInt(months, 10) || 0;
      const durationInMonths = (y * 12) + m;
      const finalExpiryDate = expiryDate;

      const newProduct = await productService.addProduct(
        {
          name: name.trim(),
          brand: brand.trim(),
          category,
          purchase_date: purchaseDate.toISOString(),
          warranty_duration: durationInMonths,
          warranty_unit: "months",
          expiry_date: finalExpiryDate.toISOString(),
          invoice_url: invoiceUrl,
          warranty_card_url: warrantyCardUrl,
        }
      );

      // Schedule notifications on creation
      try {
        await notificationService.scheduleWarrantyNotifications(
          name.trim(),
          finalExpiryDate.toISOString(),
          newProduct.id
        );
      } catch (e) {
        console.warn("Could not schedule notifications:", e);
      }

      // ─── Immediate Email Catch-up ────────────────────────
      try {
        const BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL || "http://localhost:3000";
        await fetch(`${BACKEND_URL}/api/cron/check-single/${newProduct.id}`);
      } catch (e) {
        console.warn("Could not trigger immediate email check:", e);
      }

      const successMsg = "Product added! Support details were auto-fetched for " + brand.trim() + ".";
      Alert.alert("Success", successMsg);
      resetForm();
      navigation.goBack();
    } catch (error: any) {
      Alert.alert("Error", error.message || "Failed to save product.");
    } finally {
      setLoading(false);
    }
  };

  const onChangeDate = (event: any, selectedDate?: Date) => {
    setShowDatePicker(Platform.OS === "ios");
    if (selectedDate) {
      setPurchaseDate(selectedDate);
      const y = parseInt(years, 10) || 0;
      const m = parseInt(months, 10) || 0;
      setExpiryDate(addMonths(selectedDate, (y * 12) + m));
    }
  };

  const onChangeExpiry = (event: any, selectedDate?: Date) => {
    setShowExpiryPicker(Platform.OS === "ios");
    if (selectedDate) {
      setExpiryDate(selectedDate);

      // Calculate years/months from difference
      const totalMonths = Math.max(0,
        (selectedDate.getFullYear() - purchaseDate.getFullYear()) * 12 +
        (selectedDate.getMonth() - purchaseDate.getMonth())
      );
      setYears(Math.floor(totalMonths / 12).toString());
      setMonths((totalMonths % 12).toString());
    }
  };

  const onYearsChange = (text: string) => {
    setYears(text);
    const y = parseInt(text, 10) || 0;
    const m = parseInt(months, 10) || 0;
    setExpiryDate(addMonths(purchaseDate, (y * 12) + m));
  };

  const onMonthsChange = (text: string) => {
    setMonths(text);
    const y = parseInt(years, 10) || 0;
    const m = parseInt(text, 10) || 0;
    setExpiryDate(addMonths(purchaseDate, (y * 12) + m));
  };

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.background} />

      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <ChevronLeft size={22} color={COLORS.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Add Product</Text>
        <View style={{ width: 40 }} />
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {/* AI Scan Entry Point */}
          <TouchableOpacity
            style={styles.aiScanBox}
            onPress={() => navigation.navigate("OCRScanner")}
          >
            <View style={styles.aiScanIcon}>
              <ScanLine size={24} color={COLORS.white} />
            </View>
            <View style={styles.aiScanContent}>
              <Text style={styles.aiScanTitle}>Smart Scan with AI</Text>
              <Text style={styles.aiScanSubtitle}>Scan receipt to auto-fill product details</Text>
            </View>
            <ScanLine size={20} color={COLORS.primary} />
          </TouchableOpacity>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Product Details</Text>
            <Input label="Product Name" placeholder="e.g. MacBook Pro M3" value={name} onChangeText={setName} />
            <Input label="Brand" placeholder="e.g. Apple" value={brand} onChangeText={setBrand} />
            <CategoryPicker label="Category" value={category} onValueChange={setCategory} />
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Warranty Info</Text>
            <View style={styles.row}>
              <View style={{ flex: 1, marginRight: SPACING.s }}>
                <Text style={styles.label}>Purchase Date</Text>
                <TouchableOpacity style={styles.datePicker} onPress={() => setShowDatePicker(true)}>
                  <CalendarIcon size={18} color={COLORS.primary} />
                  <Text style={styles.dateText}>{format(purchaseDate, "dd MMM yyyy")}</Text>
                </TouchableOpacity>
              </View>
              <View style={{ flex: 1, marginLeft: SPACING.s }}>
                <Text style={styles.label}>Expiry Date</Text>
                <TouchableOpacity style={styles.datePicker} onPress={() => setShowExpiryPicker(true)}>
                  <CalendarIcon size={18} color={COLORS.danger} />
                  <Text style={styles.dateText}>{format(expiryDate, "dd MMM yyyy")}</Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.sectionDivider} />

            <View style={styles.row}>
              <View style={{ flex: 1, marginRight: SPACING.s }}>
                <Input
                  label="Years"
                  placeholder="0"
                  value={years}
                  onChangeText={onYearsChange}
                  keyboardType="numeric"
                />
              </View>
              <View style={{ flex: 1, marginLeft: SPACING.s }}>
                <Input
                  label="Months"
                  placeholder="0"
                  value={months}
                  onChangeText={onMonthsChange}
                  keyboardType="numeric"
                />
              </View>
            </View>



            {showDatePicker && (
              <DateTimePicker
                value={purchaseDate}
                mode="date"
                display="default"
                onChange={onChangeDate}
                maximumDate={new Date()}
              />
            )}

            {showExpiryPicker && (
              <DateTimePicker
                value={expiryDate}
                mode="date"
                display="default"
                onChange={onChangeExpiry}
                minimumDate={purchaseDate}
              />
            )}
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Documents</Text>
            <View style={styles.row}>
              <View style={styles.uploadContainer}>{renderPreview(invoiceUri, "invoice")}</View>
              <View style={[styles.uploadContainer, { marginLeft: SPACING.m }]}>
                {renderPreview(warrantyCardUri, "warranty")}
              </View>
            </View>
          </View>



          <View style={styles.footer}>
            <Button title="Save Product" onPress={handleSubmit} loading={loading} size="large" />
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
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: SPACING.l,
    paddingVertical: SPACING.m,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  backButton: {
    padding: SPACING.s,
    marginLeft: -SPACING.s,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "600",
    color: COLORS.text,
  },
  scrollContent: {
    padding: SPACING.xl,
    paddingBottom: 100,
    maxWidth: WEB_MAX_WIDTH,
    width: "100%",
    alignSelf: "center",
  },
  section: {
    marginBottom: SPACING.xl,
  },
  aiScanBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.l,
    padding: SPACING.m,
    marginBottom: SPACING.xl,
    borderWidth: 1,
    borderColor: COLORS.primaryLight,
    ...SHADOW.sm,
  },
  aiScanIcon: {
    width: 48,
    height: 48,
    borderRadius: RADIUS.m,
    backgroundColor: COLORS.primary,
    justifyContent: "center",
    alignItems: "center",
    marginRight: SPACING.m,
  },
  aiScanContent: {
    flex: 1,
  },
  aiScanTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: COLORS.text,
  },
  aiScanSubtitle: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: COLORS.text,
    marginBottom: SPACING.m,
  },
  sectionDivider: {
    height: 1,
    backgroundColor: COLORS.borderLight,
    marginVertical: SPACING.m,
  },
  row: {
    flexDirection: "row",
  },
  label: {
    fontSize: 13,
    fontWeight: "500",
    color: COLORS.textSecondary,
    marginBottom: 6,
  },
  datePicker: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.m,
    padding: SPACING.m,
    height: 50,
  },
  dateText: {
    marginLeft: SPACING.s,
    fontSize: 15,
    color: COLORS.text,
  },
  unitRow: {
    flexDirection: "row",
    gap: SPACING.s,
    marginTop: -SPACING.s,
  },
  unitBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: RADIUS.m,
    backgroundColor: COLORS.surface,
    alignItems: "center",
  },
  unitBtnActive: {
    backgroundColor: COLORS.primary,
  },
  unitText: {
    fontSize: 14,
    fontWeight: "600",
    color: COLORS.textSecondary,
  },
  unitTextActive: {
    color: COLORS.white,
  },
  uploadContainer: {
    flex: 1,
    aspectRatio: 1,
    minHeight: 140,
  },
  uploadPlaceholder: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderWidth: 1.5,
    borderColor: COLORS.primaryLight,
    borderStyle: "dashed",
    borderRadius: RADIUS.l,
    justifyContent: "center",
    alignItems: "center",
    padding: SPACING.s,
  },
  uploadText: {
    fontSize: 12,
    color: COLORS.textSecondary,
    textAlign: "center",
    marginTop: SPACING.s,
    marginBottom: SPACING.s,
  },
  uploadActions: {
    flexDirection: "row",
    gap: SPACING.s,
  },
  uploadActionBtn: {
    padding: 8,
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.s,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  previewContainer: {
    flex: 1,
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.l,
    overflow: "hidden",
    ...SHADOW.sm,
    position: "relative",
  },
  previewImage: {
    width: "100%",
    height: "100%",
  },
  pdfPreview: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: COLORS.surface,
  },
  pdfName: {
    marginTop: SPACING.s,
    fontSize: 12,
    color: COLORS.text,
    maxWidth: "80%",
  },
  removeBtn: {
    position: "absolute",
    top: 8,
    right: 8,
    backgroundColor: COLORS.danger,
    borderRadius: 15,
    padding: 6,
    ...SHADOW.sm,
  },
  removeTextBtn: {
    marginTop: 8,
    alignItems: "center",
  },
  removeText: {
    fontSize: 12,
    fontWeight: "600",
    color: COLORS.danger,
    textDecorationLine: "underline",
  },
  footer: {
    marginTop: SPACING.m,
  },
});
