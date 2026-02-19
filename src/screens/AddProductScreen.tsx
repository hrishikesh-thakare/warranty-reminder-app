import React, { useState } from "react";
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
} from "react-native";
import { COLORS, SPACING } from "../constants/theme";
import { Input } from "../components/ui/Input";
import { Button } from "../components/ui/Button";
import { CategoryPicker } from "../components/ui/CategoryPicker";
import DateTimePicker from "@react-native-community/datetimepicker";
import * as ImagePicker from "expo-image-picker";
import { Camera, Calendar as CalendarIcon } from "lucide-react-native";
import { productService } from "../services/productService";
import { notificationService } from "../services/notificationService";
import { addMonths, format } from "date-fns";

export const AddProductScreen = ({ navigation }: any) => {
  const [name, setName] = useState("");
  const [brand, setBrand] = useState("");
  const [category, setCategory] = useState("");
  const [purchaseDate, setPurchaseDate] = useState(new Date());
  const [duration, setDuration] = useState("");
  const [invoiceUri, setInvoiceUri] = useState<string | null>(null);
  const [warrantyCardUri, setWarrantyCardUri] = useState<string | null>(null);

  // Service Info
  const [phone, setPhone] = useState("");
  const [website, setWebsite] = useState("");
  const [address, setAddress] = useState("");

  const [loading, setLoading] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);

  React.useEffect(() => {
    notificationService.registerForPushNotificationsAsync();
  }, []);

  const handleImagePick = async (type: "invoice" | "warranty") => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      quality: 0.8,
    });

    if (!result.canceled) {
      if (type === "invoice") setInvoiceUri(result.assets[0].uri);
      else setWarrantyCardUri(result.assets[0].uri);
    }
  };

  const handleCamera = async (type: "invoice" | "warranty") => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert("Permission needed", "Camera permission is required");
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      quality: 0.8,
    });

    if (!result.canceled) {
      if (type === "invoice") setInvoiceUri(result.assets[0].uri);
      else setWarrantyCardUri(result.assets[0].uri);
    }
  };

  const handleSubmit = async () => {
    if (!name || !duration) {
      Alert.alert("Error", "Please fill in all required fields");
      return;
    }

    setLoading(true);
    try {
      let invoiceUrl = "";
      if (invoiceUri) {
        invoiceUrl = await productService.uploadImage(invoiceUri, "invoices");
      }

      let warrantyCardUrl = "";
      if (warrantyCardUri) {
        warrantyCardUrl = await productService.uploadImage(
          warrantyCardUri,
          "warranties",
        );
      }

      const warrantyDuration = parseInt(duration, 10);
      const expiryDate = addMonths(purchaseDate, warrantyDuration);

      const newProduct = await productService.addProduct(
        {
          name,
          brand,
          category,
          purchase_date: purchaseDate.toISOString(),
          warranty_duration: warrantyDuration,
          warranty_unit: "months",
          expiry_date: expiryDate.toISOString(),
          invoice_url: invoiceUrl,
          warranty_card_url: warrantyCardUrl,
        },
        {
          phone,
          website,
          address,
        },
      );

      await notificationService.scheduleWarrantyNotifications(
        name,
        expiryDate.toISOString(),
        newProduct.id,
      );

      Alert.alert("Success", "Product added successfully");
      navigation.navigate("Dashboard");
    } catch (error: any) {
      Alert.alert("Error", error.message || "Failed to add product");
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      style={{ flex: 1, backgroundColor: COLORS.background }}
    >
      <ScrollView
        style={styles.container}
        contentContainerStyle={{ paddingBottom: 40 }}
      >
        <Text style={styles.title}>Add New Product</Text>

        <Input
          label="Product Name *"
          value={name}
          onChangeText={setName}
          placeholder="e.g. MacBook Pro"
        />
        <Input
          label="Brand *"
          value={brand}
          onChangeText={setBrand}
          placeholder="e.g. Apple"
        />
        <CategoryPicker
          label="Category"
          value={category}
          onValueChange={setCategory}
        />

        <View style={styles.dateContainer}>
          <Text style={styles.label}>Purchase Date</Text>
          <TouchableOpacity
            style={styles.dateButton}
            onPress={() => setShowDatePicker(true)}
          >
            <CalendarIcon size={20} color={COLORS.textSecondary} />
            <Text style={styles.dateText}>
              {format(purchaseDate, "dd MMM yyyy")}
            </Text>
          </TouchableOpacity>
          {showDatePicker && (
            <DateTimePicker
              value={purchaseDate}
              mode="date"
              display="default"
              onChange={(event, selectedDate) => {
                setShowDatePicker(false);
                if (selectedDate) setPurchaseDate(selectedDate);
              }}
            />
          )}
        </View>

        <Input
          label="Warranty Duration (Months) *"
          value={duration}
          onChangeText={setDuration}
          keyboardType="numeric"
          placeholder="e.g. 12"
        />

        <View style={styles.divider} />
        <Text style={styles.sectionTitle}>Service Contact Info (Optional)</Text>
        <Input
          label="Support Phone"
          value={phone}
          onChangeText={setPhone}
          keyboardType="phone-pad"
          placeholder="e.g. 1-800-MY-APPLE"
        />
        <Input
          label="Website"
          value={website}
          onChangeText={setWebsite}
          keyboardType="url"
          autoCapitalize="none"
          placeholder="e.g. support.apple.com"
        />
        <Input
          label="Service Center Address"
          value={address}
          onChangeText={setAddress}
          placeholder="e.g. 123 Tech Park, NY"
          multiline
        />
        <View style={styles.divider} />

        {/* Invoice Upload */}
        <View style={styles.imageSection}>
          <Text style={styles.label}>Purchase Invoice</Text>
          <View style={styles.imageButtons}>
            <TouchableOpacity
              style={styles.imageButton}
              onPress={() => handleImagePick("invoice")}
            >
              <Text style={styles.imageButtonText}>Upload Invoice</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.imageButton, styles.cameraButton]}
              onPress={() => handleCamera("invoice")}
            >
              <Camera size={20} color={COLORS.white} />
            </TouchableOpacity>
          </View>
          {invoiceUri && (
            <Image source={{ uri: invoiceUri }} style={styles.previewImage} />
          )}
        </View>

        {/* Warranty Card Upload */}
        <View style={styles.imageSection}>
          <Text style={styles.label}>Warranty Card</Text>
          <View style={styles.imageButtons}>
            <TouchableOpacity
              style={styles.imageButton}
              onPress={() => handleImagePick("warranty")}
            >
              <Text style={styles.imageButtonText}>Upload Card</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.imageButton, styles.cameraButton]}
              onPress={() => handleCamera("warranty")}
            >
              <Camera size={20} color={COLORS.white} />
            </TouchableOpacity>
          </View>
          {warrantyCardUri && (
            <Image
              source={{ uri: warrantyCardUri }}
              style={styles.previewImage}
            />
          )}
        </View>

        <Button
          title="Save Product"
          onPress={handleSubmit}
          loading={loading}
          style={styles.submitButton}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: SPACING.m,
  },
  title: {
    fontSize: 24,
    fontWeight: "bold",
    color: COLORS.text,
    marginBottom: SPACING.l,
    marginTop: SPACING.s,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "600",
    color: COLORS.text,
    marginBottom: SPACING.m,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginBottom: SPACING.l,
    marginTop: SPACING.s,
  },
  dateContainer: {
    marginBottom: SPACING.m,
  },
  label: {
    fontSize: 14,
    fontWeight: "500",
    color: COLORS.text,
    marginBottom: SPACING.s,
  },
  dateButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    padding: 12,
  },
  dateText: {
    marginLeft: SPACING.s,
    fontSize: 16,
    color: COLORS.text,
  },
  imageSection: {
    marginBottom: SPACING.l,
  },
  imageButtons: {
    flexDirection: "row",
    gap: SPACING.m,
    marginBottom: SPACING.s,
  },
  imageButton: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.primary,
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 16,
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  imageButtonText: {
    color: COLORS.primary,
    fontWeight: "600",
  },
  cameraButton: {
    backgroundColor: COLORS.primary,
    flex: 0.3,
  },
  previewImage: {
    width: "100%",
    height: 200,
    borderRadius: 8,
    resizeMode: "cover",
    marginTop: SPACING.s,
  },
  submitButton: {
    marginBottom: SPACING.xl,
  },
});
