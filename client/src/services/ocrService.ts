import { auth } from "./firebase";

// -------------------------------------------------------------------
// OCR Service — Cloudinary-first flow
// -------------------------------------------------------------------
// Flow: User captures image → upload to Cloudinary → send URL to backend
//       → backend downloads image → Google Document AI → structured fields
//
// Fallback: send raw base64 directly (for PDFs or when Cloudinary fails)
// -------------------------------------------------------------------

const BACKEND_URL =
  process.env.EXPO_PUBLIC_BACKEND_URL || "http://localhost:3000";

const CLOUDINARY_CLOUD_NAME =
  process.env.EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME || "";
const CLOUDINARY_UPLOAD_PRESET =
  process.env.EXPO_PUBLIC_CLOUDINARY_UPLOAD_PRESET || "";

// ─── Types ──────────────────────────────────────────────

export interface OCRResult {
  productName: string;
  brand: string;
  purchaseDate: string;
  sellerName: string;
  totalAmount: string;
  invoiceNumber: string;
}

export type OCRStage = "uploading" | "scanning";

// ─── Service ────────────────────────────────────────────

export const ocrService = {
  /**
   * Upload the image to Cloudinary first, then send the secure URL
   * to the backend for Document AI processing.
   */
  scanFromUri: async (
    imageUri: string,
    onStageChange?: (stage: OCRStage) => void,
  ): Promise<OCRResult> => {
    const user = auth.currentUser;
    if (!user) throw new Error("Not authenticated");

    // Step 1 — Upload to Cloudinary
    onStageChange?.("uploading");
    const cloudinaryUrl = await uploadToCloudinary(imageUri, user.uid);

    // Step 2 — Send Cloudinary URL to backend OCR endpoint
    const idToken = await user.getIdToken();

    console.log(`[OCR] Sending request to: ${BACKEND_URL}/api/ocr`);
    console.log(`[OCR] Image URL: ${cloudinaryUrl}`);

    try {
      onStageChange?.("scanning");
      const response = await fetch(`${BACKEND_URL}/api/ocr`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ imageUrl: cloudinaryUrl }),
      });

      if (!response.ok) {
        const errorBody = await response.text();
        console.error("[OCR] Backend error:", response.status, errorBody);
        throw new Error(
          `OCR request failed (${response.status}): ${errorBody}`,
        );
      }

      console.log("[OCR] Success");
      return (await response.json()) as OCRResult;
    } catch (error: any) {
      console.error("[OCR] Network/Fetch error:", error);
      throw error;
    }
  },

  /**
   * Fallback: send raw base64 directly (useful for PDFs or large files
   * that don't go through Cloudinary easily).
   */
  scanFromBase64: async (
    base64Image: string,
    mimeType = "image/jpeg",
    onStageChange?: (stage: OCRStage) => void,
  ): Promise<OCRResult> => {
    const user = auth.currentUser;
    if (!user) throw new Error("Not authenticated");

    const idToken = await user.getIdToken();

    onStageChange?.("scanning");
    const response = await fetch(`${BACKEND_URL}/api/ocr`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ imageBase64: base64Image, mimeType }),
    });

    if (!response.ok) {
      const errorBody = await response.text();
      console.error("[OCR] Backend error:", response.status, errorBody);
      throw new Error(`OCR request failed (${response.status})`);
    }

    return (await response.json()) as OCRResult;
  },
};

// ─── Cloudinary Upload Helper ───────────────────────────

async function uploadToCloudinary(
  imageUri: string,
  userId: string,
): Promise<string> {
  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_UPLOAD_PRESET) {
    throw new Error(
      "Cloudinary not configured. Set EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME and EXPO_PUBLIC_CLOUDINARY_UPLOAD_PRESET.",
    );
  }

  const fileName = imageUri.split("/").pop() || "scan.jpg";
  const ext = fileName.split(".").pop()?.toLowerCase();
  const isPDF = ext === "pdf";
  const mimeType = isPDF ? "application/pdf" : `image/${ext || "jpeg"}`;

  const formData = new FormData();
  // @ts-ignore — React Native FormData requires this shape
  formData.append("file", {
    uri: imageUri,
    name: fileName,
    type: mimeType,
  });
  formData.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);
  formData.append("folder", `warranty_app/${userId}/ocr_scans`);

  console.log(`[Cloudinary] Starting upload for: ${imageUri}`);
  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`,
    { method: "POST", body: formData },
  );

  if (!res.ok) {
    const errText = await res.text();
    console.error("[Cloudinary] Upload failed:", res.status, errText);
    throw new Error(`Cloudinary upload failed: ${errText}`);
  }

  const data = await res.json();
  console.log("[Cloudinary] Upload success:", data.secure_url);
  if (data.error) throw new Error(data.error.message);

  return data.secure_url;
}
