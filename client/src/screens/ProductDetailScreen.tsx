import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Alert,
  Linking,
  RefreshControl,
  TouchableOpacity,
  Platform,
  StatusBar,
  Share,
  Clipboard,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Product } from "../types";
import { productService } from "../services/productService";
import { notificationService } from "../services/notificationService";
import { COLORS, SPACING, RADIUS, SHADOW, WEB_MAX_WIDTH } from "../constants/theme";
import { differenceInDays, parseISO, format } from "date-fns";
import { useFocusEffect } from "@react-navigation/native";
import { Button } from "../components/ui/Button";
import {
  Phone,
  Globe,
  Trash2,
  Edit,
  MapPin,
  FileText,
  ChevronLeft,
  Share2,
  AlertCircle,
  CheckCircle,
  Clock,
  X,
  Copy,
  Mail,
} from "lucide-react-native";
import * as WebBrowser from "expo-web-browser";
import { auth } from "../services/firebase";
import { familyService } from "../services/familyService";
import { Modal, TextInput, KeyboardAvoidingView } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { ShieldCheck, Eye, EyeOff, Unlock, Lock } from "lucide-react-native";


export const ProductDetailScreen = ({ route, navigation }: any) => {
  const { productId } = route.params;
  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [canModify, setCanModify] = useState(false);
  const [updatingClaim, setUpdatingClaim] = useState(false);

  // OpenAI Email Generation State
  const [emailModalVisible, setEmailModalVisible] = useState(false);
  const [emailDraft, setEmailDraft] = useState("");
  const [loadingEmail, setLoadingEmail] = useState(false);
  const [issueDescription, setIssueDescription] = useState("");
  const [showIssueInput, setShowIssueInput] = useState(false);

  // Vault State
  const [vaultModalVisible, setVaultModalVisible] = useState(false);
  const [vaultPin, setVaultPin] = useState("");
  const [pendingDocUri, setPendingDocUri] = useState<string | null>(null);
  const [vaultError, setVaultError] = useState(false);
  const [showVaultPin, setShowVaultPin] = useState(false);

  const hashPin = (pin: string): string => {
    let hash = 0;
    for (let i = 0; i < pin.length; i++) {
      const char = pin.charCodeAt(i);
      hash = (hash << 5) - hash + char;
      hash |= 0;
    }
    return hash.toString(36);
  };

  const handleOpenDocument = async (uri: string) => {
    try {
      const storedHash = await AsyncStorage.getItem("digilocker_pin_hash");
      if (!storedHash) {
        Alert.alert(
          "Vault PIN Required",
          "You must set a Vault PIN before viewing documents. Please go to the Vault tab to set your PIN.",
          [
            { text: "Cancel", style: "cancel" },
            {
              text: "Go to Vault",
              onPress: () => navigation.navigate("MainApp", { screen: "Locker" })
            }
          ]
        );
      } else {
        setPendingDocUri(uri);
        setVaultModalVisible(true);
      }
    } catch (e) {
      WebBrowser.openBrowserAsync(uri);
    }
  };

  const handleVerifyVault = async () => {
    try {
      const storedHash = await AsyncStorage.getItem("digilocker_pin_hash");
      if (storedHash && hashPin(vaultPin) === storedHash) {
        setVaultModalVisible(false);
        setVaultPin("");
        setVaultError(false);
        if (pendingDocUri) {
          WebBrowser.openBrowserAsync(pendingDocUri);
        }
      } else {
        setVaultError(true);
        setVaultPin("");
      }
    } catch (e) {
      Alert.alert("Error", "Could not verify PIN.");
    }
  };

  const handleOpenEmailApp = () => {
    if (!emailDraft) return;

    // Split draft into subject and body (Gemini usually puts subject on first line)
    const lines = emailDraft.split("\n");
    let subject = `Warranty Claim: ${product?.name}`;
    let body = emailDraft;

    if (lines[0].toLowerCase().includes("subject:")) {
      subject = lines[0].replace(/subject:/i, "").trim();
      body = lines.slice(1).join("\n").trim();
    }

    const recipient = contact?.email || "";
    const subjectParam = encodeURIComponent(subject);
    const bodyParam = encodeURIComponent(body);
    const mailtoUrl = `mailto:${recipient}?subject=${subjectParam}&body=${bodyParam}`;

    console.log(`[Email] Opening mail client - Recipient: "${recipient}", URL: "${mailtoUrl}"`);

    Linking.openURL(mailtoUrl).catch(() => {
      Alert.alert("Error", "Could not open email app. Please copy the text manually.");
    });
  };

  const handleCopyToClipboard = () => {
    Clipboard.setString(emailDraft);
    Alert.alert("Copied!", "Email draft copied to clipboard.");
  };

  // OpenAI Integration
  const handleGenerateEmail = async () => {
    if (!product) return;
    setLoadingEmail(true);
    try {
      const token = await auth.currentUser?.getIdToken();
      const BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL || "http://localhost:3000";

      const pDate = product.purchase_date ? parseISO(product.purchase_date) : new Date();
      const eDate = parseISO(product.expiry_date);

      const response = await fetch(`${BACKEND_URL}/api/gemini/claim-email`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          product: {
            name: product.name,
            brand: product.brand,
            purchase_date: format(pDate, "yyyy-MM-dd"),
            expiry_date: format(eDate, "yyyy-MM-dd"),
          },
          issue: issueDescription,
        }),
      });

      const data = await response.json();
      if (data.email) {
        setEmailDraft(data.email);
        setEmailModalVisible(true);
        setShowIssueInput(false);
      } else {
        throw new Error(data.error || "Failed to generate email");
      }
    } catch (error: any) {
      Alert.alert("AI Error", error.message || "Could not generate email");
    } finally {
      setLoadingEmail(false);
    }
  };

  const loadProduct = async () => {


    try {
      const user = auth.currentUser;
      const data = await productService.getProductById(productId);
      setProduct(data);

      if (user) {
        if (data.user_id === user.uid) {
          setCanModify(true);
        } else {
          const myFamily = await familyService.getMyFamily();
          if (myFamily && myFamily.current_user_role === "admin") {
            setCanModify(true);
          }
        }
      }
    } catch (error) {
      Alert.alert("Error", "Failed to load product details");
      navigation.goBack();
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(
    React.useCallback(() => {
      loadProduct();
    }, [productId])
  );

  const handleClaimToggle = async () => {
    if (!product) return;
    setUpdatingClaim(true);
    try {
      const newStatus = !product.claim_filed;
      await productService.updateClaimStatus(productId, newStatus);
      setProduct({ ...product, claim_filed: newStatus });
      Alert.alert("Success", newStatus ? "Claim marked as filed!" : "Claim status cleared.");
    } catch (error) {
      Alert.alert("Error", "Failed to update claim status");
    } finally {
      setUpdatingClaim(false);
    }
  };

  const handleDelete = () => {
    Alert.alert("Delete Product", "This action cannot be undone.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          setLoading(true);
          try {
            try {
              await notificationService.cancelProductNotifications(productId);
            } catch (e) {
              console.warn("Notif cancel failed", e);
            }
            await productService.deleteProduct(productId);
            navigation.navigate("MainApp", {
              screen: "Dashboard",
              params: { message: `Deleted ${product?.name}` },
            });
          } catch (error: any) {
            Alert.alert("Error", error.message || "Failed to delete.");
            setLoading(false);
          }
        },
      },
    ]);
  };

  const handleShare = async () => {
    if (!product) return;
    try {
      await Share.share({
        message: `Warranty Info for ${product.name} (${product.brand}). Expires on ${format(parseISO(product.expiry_date), "dd MMM yyyy")}.`,
      });
    } catch (error) {
      console.log(error);
    }
  };

  if (loading) {
    return (
      <View style={styles.centerLoading}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  if (!product) return null;

  const expiryDate = parseISO(product.expiry_date);
  const daysLeft = differenceInDays(expiryDate, new Date());
  const purchaseDate = product.purchase_date ? parseISO(product.purchase_date) : new Date();
  const contact = (product as any).service_contacts?.[0];
  console.log(`[ProductDetail] Contact for ${product.name}:`, contact);

  const getStatusColor = () => {
    if (daysLeft < 0) return COLORS.danger;
    if (daysLeft <= 30) return COLORS.warning;
    return COLORS.success;
  };

  const getStatusIcon = () => {
    if (daysLeft < 0) return AlertCircle;
    if (daysLeft <= 30) return Clock;
    return CheckCircle;
  };

  const StatusIcon = getStatusIcon();

  const renderPreview = (uri?: string, label?: string) => {
    if (!uri) return null;
    const isPDF = uri.toLowerCase().includes("pdf");

    return (
      <TouchableOpacity style={styles.docCard} onPress={() => handleOpenDocument(uri)}>
        <View style={styles.docIcon}>
          <FileText size={20} color={COLORS.primary} />
        </View>
        <View style={styles.docInfo}>
          <Text style={styles.docTitle}>{label}</Text>
          <Text style={styles.docSubtitle}>{isPDF ? "PDF Document" : "Image File"}</Text>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.background} />

      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.iconButton}>
          <ChevronLeft size={22} color={COLORS.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>{product.name}</Text>
        <View style={styles.headerActions}>
          <TouchableOpacity onPress={handleShare} style={styles.iconButton}>
            <Share2 size={18} color={COLORS.text} />
          </TouchableOpacity>
          {canModify && (
            <TouchableOpacity
              onPress={() => navigation.navigate("EditProduct", { productId })}
              style={[styles.iconButton, { marginLeft: 8 }]}
            >
              <Edit size={18} color={COLORS.primary} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadProduct(); }} />
        }
      >
        {/* Status Banner */}
        <View style={[styles.statusCard, { borderLeftColor: getStatusColor(), borderLeftWidth: 3 }]}>
          <View style={[styles.statusIconBg, { backgroundColor: getStatusColor() + "14" }]}>
            <StatusIcon size={28} color={getStatusColor()} />
          </View>
          <View style={styles.statusContent}>
            <Text style={[styles.statusTitle, { color: getStatusColor() }]}>
              {daysLeft < 0 ? "Expired" : daysLeft === 0 ? "Expires Today" : `${daysLeft} Days Left`}
            </Text>
            <Text style={styles.statusSubtitle}>
              Expires on {format(expiryDate, "dd MMM yyyy")}
            </Text>
          </View>
        </View>

        {/* Product Info */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Product Details</Text>
          <View style={styles.infoCard}>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Brand</Text>
              <Text style={styles.infoValue}>{product.brand}</Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Category</Text>
              <Text style={styles.infoValue}>{product.category}</Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Purchased</Text>
              <Text style={styles.infoValue}>{format(purchaseDate, "dd MMM yyyy")}</Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Duration</Text>
              <Text style={styles.infoValue}>{product.warranty_duration} {product.warranty_unit}</Text>
            </View>
          </View>
        </View>

        {/* Claim Status */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Warranty Claim</Text>
          <View style={styles.claimCard}>
            <View style={{ flex: 1 }}>
              <Text style={styles.claimTitle}>
                {product.claim_filed ? "Claim Filed ✓" : "No Claims Filed"}
              </Text>
              <Text style={styles.claimSubtitle}>
                {product.claim_filed ? "You have marked this as claimed." : "Tap to mark a warranty claim."}
              </Text>
            </View>
            <TouchableOpacity
              style={[styles.toggleButton, product.claim_filed ? styles.toggleActive : styles.toggleInactive]}
              onPress={handleClaimToggle}
              disabled={updatingClaim}
            >
              <View style={[styles.toggleKnob, product.claim_filed ? styles.knobActive : styles.knobInactive]} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Documents */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Documents</Text>
          {!product.invoice_url && !product.warranty_card_url ? (
            <Text style={styles.emptyText}>No documents attached.</Text>
          ) : (
            <View style={{ gap: SPACING.s }}>
              {renderPreview(product.invoice_url, "Purchase Invoice")}
              {renderPreview(product.warranty_card_url, "Warranty Card")}
            </View>
          )}
        </View>

        {/* Support Info */}
        {(contact?.phone || contact?.website || contact?.address || contact?.email) && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Support Contact</Text>
            <View style={styles.infoCard}>
              {contact.phone && (
                <TouchableOpacity style={styles.contactRow} onPress={() => Linking.openURL(`tel:${contact.phone}`)}>
                  <View style={styles.contactIcon}><Phone size={16} color={COLORS.primary} /></View>
                  <Text style={styles.contactText}>{contact.phone}</Text>
                </TouchableOpacity>
              )}
              {contact.email && (
                <TouchableOpacity style={styles.contactRow} onPress={() => Linking.openURL(`mailto:${contact.email}`)}>
                  <View style={styles.contactIcon}><Mail size={16} color={COLORS.primary} /></View>
                  <Text style={styles.contactText}>{contact.email}</Text>
                </TouchableOpacity>
              )}
              {contact.website && (
                <TouchableOpacity
                  style={styles.contactRow}
                  onPress={() => WebBrowser.openBrowserAsync(contact.website.startsWith("http") ? contact.website : `https://${contact.website}`)}
                >
                  <View style={styles.contactIcon}><Globe size={16} color={COLORS.primary} /></View>
                  <Text style={styles.contactText}>{contact.website}</Text>
                </TouchableOpacity>
              )}

            </View>
          </View>
        )}

        {/* Find Service Centers */}
        <View style={styles.section}>
          <Button
            title="Find Nearby Service Centers"
            variant="outline"
            icon={<MapPin size={18} color={COLORS.primary} />}
            onPress={() =>
              navigation.navigate("ServiceCenterMap", {
                brand: product.brand,
                product: product.name,
              })
            }
          />
          <View style={{ height: 10 }} />
          <Button
            title="Generate Claim Email (AI)"
            variant="primary"
            icon={<Mail size={18} color={COLORS.white} />}
            onPress={() => setShowIssueInput(true)}
          />
        </View>

        {/* AI Email Modal */}
        <Modal visible={showIssueInput} transparent animationType="slide">
          <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
              <Text style={styles.modalTitle}>Describe the Issue</Text>
              <Text style={styles.modalSubtitle}>What's wrong with your product?</Text>
              <TextInput
                style={styles.issueInput}
                placeholder="e.g. Screen flickering, won't turn on..."
                value={issueDescription}
                onChangeText={setIssueDescription}
                multiline
              />
              <View style={styles.modalActions}>
                <Button title="Cancel" variant="outline" onPress={() => setShowIssueInput(false)} style={{ flex: 1 }} />
                <Button title="Generate" variant="primary" onPress={handleGenerateEmail} loading={loadingEmail} style={{ flex: 1 }} />
              </View>
            </View>
          </View>
        </Modal>


        {/* Email Draft Modal */}
        <Modal visible={emailModalVisible} animationType="slide">
          <SafeAreaView style={styles.fullscreenModal}>
            <View style={styles.modalHeader}>
              <Text style={styles.headerTitle}>Draft Email</Text>
              <TouchableOpacity onPress={() => setEmailModalVisible(false)}>
                <X size={24} color={COLORS.text} />
              </TouchableOpacity>
            </View>
            <View style={styles.emailContainer}>
              <TextInput
                style={styles.emailInput}
                value={emailDraft}
                multiline
                editable={false}
              />
            </View>
            <View style={styles.modalFooter}>
              <Button
                title="Copy"
                variant="outline"
                icon={<Copy size={16} color={COLORS.primary} />}
                onPress={handleCopyToClipboard}
                style={{ flex: 1, marginRight: 8 }}
              />
              <Button
                title="Open Mail"
                variant="primary"
                icon={<Mail size={16} color={COLORS.white} />}
                onPress={handleOpenEmailApp}
                style={{ flex: 2 }}
              />
            </View>
          </SafeAreaView>
        </Modal>

        {/* Vault PIN Modal */}
        <Modal visible={vaultModalVisible} transparent animationType="slide">
          <View style={styles.vaultOverlay}>
            <KeyboardAvoidingView
              behavior={Platform.OS === "ios" ? "padding" : "height"}
              style={styles.vaultContent}
            >
              <View style={styles.vaultIconContainer}>
                <ShieldCheck size={48} color={COLORS.primary} />
              </View>
              <Text style={styles.vaultTitle}>Secure Vault</Text>
              <Text style={styles.vaultSubtitle}>Enter your PIN to preview document</Text>

              <View style={styles.pinContainer}>
                <TextInput
                  style={[styles.pinInput, vaultError && styles.pinError]}
                  value={vaultPin}
                  onChangeText={(t) => { setVaultPin(t); setVaultError(false); }}
                  placeholder="••••"
                  placeholderTextColor={COLORS.textTertiary}
                  keyboardType="numeric"
                  secureTextEntry={!showVaultPin}
                  maxLength={6}
                  autoFocus
                />
                <TouchableOpacity onPress={() => setShowVaultPin(!showVaultPin)} style={styles.eyeIcon}>
                  {showVaultPin ? <EyeOff size={18} color={COLORS.textSecondary} /> : <Eye size={18} color={COLORS.textSecondary} />}
                </TouchableOpacity>
              </View>

              {vaultError && <Text style={styles.vaultErrorText}>Incorrect PIN</Text>}

              <View style={styles.vaultActions}>
                <Button
                  title="Cancel"
                  variant="outline"
                  onPress={() => {
                    setVaultModalVisible(false);
                    setVaultPin("");
                    setVaultError(false);
                  }}
                  style={{ flex: 1 }}
                />
                <Button
                  title="Unlock"
                  onPress={handleVerifyVault}
                  style={{ flex: 1 }}
                  icon={<Unlock size={18} color={COLORS.white} />}
                />
              </View>
            </KeyboardAvoidingView>
          </View>
        </Modal>

        {canModify && (
          <View style={styles.dangerZone}>
            <Button
              title="Delete Product"
              variant="outline"
              icon={<Trash2 size={16} color={COLORS.danger} />}
              onPress={handleDelete}
              style={{ borderColor: COLORS.danger }}
              textStyle={{ color: COLORS.danger }}
            />
          </View>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView >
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
    justifyContent: "space-between",
    paddingHorizontal: SPACING.l,
    paddingVertical: SPACING.m,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "600",
    color: COLORS.text,
    flex: 1,
    textAlign: "center",
  },
  headerActions: {
    flexDirection: "row",
    width: 68,
    justifyContent: "flex-end",
  },
  iconButton: {
    padding: 8,
    borderRadius: RADIUS.m,
    backgroundColor: COLORS.surface,
  },
  scrollContent: {
    padding: SPACING.xl,
    maxWidth: WEB_MAX_WIDTH,
    width: "100%",
    alignSelf: "center",
  },
  statusCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.l,
    padding: SPACING.m,
    marginBottom: SPACING.l,
    ...SHADOW.sm,
  },
  statusIconBg: {
    width: 52,
    height: 52,
    borderRadius: RADIUS.l,
    justifyContent: "center",
    alignItems: "center",
    marginRight: SPACING.m,
  },
  statusContent: {
    flex: 1,
  },
  statusTitle: {
    fontSize: 20,
    fontWeight: "700",
    marginBottom: 2,
  },
  statusSubtitle: {
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  section: {
    marginBottom: SPACING.xl,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: COLORS.text,
    marginBottom: SPACING.s,
  },
  infoCard: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.l,
    padding: SPACING.m,
    ...SHADOW.sm,
  },
  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: SPACING.s,
  },
  infoLabel: {
    fontSize: 14,
    color: COLORS.textSecondary,
  },
  infoValue: {
    fontSize: 14,
    color: COLORS.text,
    fontWeight: "600",
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.surface,
  },
  claimCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.l,
    padding: SPACING.m,
    ...SHADOW.sm,
  },
  claimTitle: {
    fontSize: 15,
    fontWeight: "600",
    color: COLORS.text,
    marginBottom: 2,
  },
  claimSubtitle: {
    fontSize: 12,
    color: COLORS.textSecondary,
    maxWidth: 200,
  },
  toggleButton: {
    width: 48,
    height: 28,
    borderRadius: 14,
    padding: 2,
    justifyContent: "center",
  },
  toggleActive: {
    backgroundColor: COLORS.success,
  },
  toggleInactive: {
    backgroundColor: COLORS.border,
  },
  toggleKnob: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: COLORS.white,
  },
  knobActive: {
    alignSelf: "flex-end",
  },
  knobInactive: {
    alignSelf: "flex-start",
  },
  docCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.l,
    padding: SPACING.m,
    ...SHADOW.sm,
  },
  docIcon: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.m,
    backgroundColor: COLORS.primaryLight,
    justifyContent: "center",
    alignItems: "center",
    marginRight: SPACING.m,
  },
  docInfo: {
    flex: 1,
  },
  docTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: COLORS.text,
  },
  docSubtitle: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  contactRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: SPACING.s,
    gap: SPACING.s,
  },
  contactIcon: {
    width: 32,
    height: 32,
    borderRadius: RADIUS.s,
    backgroundColor: COLORS.primaryLight,
    justifyContent: "center",
    alignItems: "center",
  },
  contactText: {
    fontSize: 14,
    color: COLORS.primary,
    flex: 1,
  },
  emptyText: {
    fontSize: 14,
    color: COLORS.textSecondary,
    fontStyle: "italic",
  },
  dangerZone: {
    marginTop: SPACING.m,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    padding: SPACING.l,
  },
  modalContent: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.l,
    padding: SPACING.l,
    ...SHADOW.lg,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: COLORS.text,
    marginBottom: SPACING.s,
  },
  modalSubtitle: {
    fontSize: 14,
    color: COLORS.textSecondary,
    marginBottom: SPACING.m,
  },
  issueInput: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.m,
    padding: SPACING.m,
    height: 100,
    textAlignVertical: "top",
    marginBottom: SPACING.l,
    color: COLORS.text,
  },
  modalActions: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: SPACING.m,
  },
  fullscreenModal: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: SPACING.l,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  emailContainer: {
    flex: 1,
    padding: SPACING.l,
  },
  emailInput: {
    flex: 1,
    textAlignVertical: "top",
    fontSize: 14,
    color: COLORS.text,
  },
  modalFooter: {
    flexDirection: "row",
    padding: SPACING.l,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  // Vault Styles
  vaultOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "center",
    alignItems: "center",
  },
  vaultContent: {
    width: "90%",
    maxWidth: 400,
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.xl,
    padding: SPACING.xl,
    alignItems: "center",
    ...SHADOW.lg,
  },
  vaultIconContainer: {
    width: 80,
    height: 80,
    borderRadius: RADIUS.xl,
    backgroundColor: COLORS.primaryLight,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: SPACING.l,
  },
  vaultTitle: {
    fontSize: 22,
    fontWeight: "700",
    color: COLORS.text,
    marginBottom: SPACING.xs,
  },
  vaultSubtitle: {
    fontSize: 14,
    color: COLORS.textSecondary,
    marginBottom: SPACING.xl,
    textAlign: "center",
  },
  pinContainer: {
    flexDirection: "row",
    alignItems: "center",
    width: "100%",
    marginBottom: SPACING.m,
  },
  pinInput: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.m,
    padding: SPACING.m,
    fontSize: 20,
    fontWeight: "700",
    color: COLORS.text,
    textAlign: "center",
    letterSpacing: 6,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  pinError: {
    borderColor: COLORS.danger,
  },
  eyeIcon: {
    position: "absolute",
    right: SPACING.m,
  },
  vaultErrorText: {
    color: COLORS.danger,
    marginBottom: SPACING.m,
    fontWeight: "500",
  },
  vaultActions: {
    flexDirection: "row",
    gap: SPACING.m,
    width: "100%",
    marginTop: SPACING.m,
  },
});

