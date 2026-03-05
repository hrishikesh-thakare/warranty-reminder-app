import { db, auth } from "./firebase";
import {
  collection,
  addDoc,
  getDocs,
  getDoc,
  doc,
  query,
  where,
  orderBy,
  updateDoc,
  deleteDoc,
} from "firebase/firestore";
import { Product, ServiceContact } from "../types";

export const productService = {
  getProducts: async () => {
    const user = auth.currentUser;
    if (!user) throw new Error("No authenticated user");

    // Get user's family_id first
    const userDoc = await getDoc(doc(db, "users", user.uid));
    const familyId = userDoc.exists() ? (userDoc.data().family_id || null) : null;

    let q;
    if (familyId) {
      // If in a family, get all products for that family
      q = query(
        collection(db, "products"),
        where("family_id", "==", familyId),
        orderBy("created_at", "desc")
      );
    } else {
      // Otherwise just get own products
      q = query(
        collection(db, "products"),
        where("user_id", "==", user.uid),
        orderBy("created_at", "desc")
      );
    }

    const querySnapshot = await getDocs(q);
    const products = querySnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    })) as Product[];

    return products;
  },

  getProductById: async (id: string) => {
    const productDoc = await getDoc(doc(db, "products", id));
    if (!productDoc.exists()) throw new Error("Product not found");

    const product = { id: productDoc.id, ...productDoc.data() } as Product;

    // Get service contacts
    const q = query(
      collection(db, "service_contacts"),
      where("product_id", "==", id)
    );
    const contactSnapshot = await getDocs(q);
    const service_contacts = contactSnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    })) as ServiceContact[];

    return { ...product, service_contacts };
  },

  addProduct: async (
    product: Omit<Product, "id" | "created_at" | "user_id" | "family_id" | "added_by_email">,
    contact?: { phone?: string; email?: string; website?: string; address?: string },
  ) => {
    const user = auth.currentUser;
    if (!user) throw new Error("No authenticated user");

    // Get user's family_id
    const userDoc = await getDoc(doc(db, "users", user.uid));
    const familyId = userDoc.exists() ? (userDoc.data().family_id || null) : null;

    const productData = {
      ...product,
      user_id: user.uid,
      family_id: familyId,
      added_by_email: user.email,
      created_at: new Date().toISOString()
    };

    let autoFetchedContact: any = null;
    const hasManualContact = contact && (contact.phone || contact.email || contact.website || contact.address);

    // Auto-fetch FIRST, before saving the product, so the UI doesn't race
    if (!hasManualContact && product.brand) {
      try {
        const BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL || "http://localhost:3000";
        const token = await user.getIdToken();

        const response = await fetch(`${BACKEND_URL}/api/brand-support/lookup`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ brand: product.brand })
        });

        if (!response.ok) {
          throw new Error(`Server returned ${response.status}`);
        }

        const supportInfo = await response.json();

        if (supportInfo.support_phone || supportInfo.support_website || supportInfo.support_email) {
          autoFetchedContact = {
            manufacturer: product.brand,
            phone: supportInfo.support_phone || "",
            email: supportInfo.support_email || "",
            website: supportInfo.support_website || "",
            address: "",
            auto_fetched: true,
          };
          console.log(`[ProductService] Auto-fetched support info ready for "${product.brand}"`);
        } else {
          throw new Error(`No support information could be found for ${product.brand}.`);
        }
      } catch (err: any) {
        console.warn("[ProductService] Auto-fetch brand support failed:", err.message);
        throw new Error(`Could not fetch support details for ${product.brand}. ${err.message}`);
      }
    }

    if (!hasManualContact && !autoFetchedContact) {
      throw new Error(`Support details are required. Could not automatically find them for ${product.brand || "this product"}.`);
    }

    // Now save the product only since we are guaranteed to have support info
    const docRef = await addDoc(collection(db, "products"), productData);
    const newProduct = { id: docRef.id, ...productData } as Product & { service_contacts?: any[] };

    // Save manual or auto-fetched contacts
    if (hasManualContact) {
      await addDoc(collection(db, "service_contacts"), {
        product_id: docRef.id,
        manufacturer: product.brand,
        phone: contact.phone || "",
        email: contact.email || "",
        website: contact.website || "",
        address: contact.address || "",
      });
      newProduct.service_contacts = [contact];
    } else if (autoFetchedContact) {
      autoFetchedContact.product_id = docRef.id;
      await addDoc(collection(db, "service_contacts"), autoFetchedContact);
      newProduct.service_contacts = [autoFetchedContact];
    }

    return newProduct;
  },

  uploadImage: async (uri: string, folder: string) => {
    try {
      const user = auth.currentUser;
      if (!user) throw new Error("Not authenticated");

      const cloudName = process.env.EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME;
      const uploadPreset = process.env.EXPO_PUBLIC_CLOUDINARY_UPLOAD_PRESET;

      if (!cloudName || !uploadPreset) {
        throw new Error("Cloudinary configuration missing");
      }

      // Create form data for upload
      const formData = new FormData();

      const fileName = uri.split("/").pop();
      const match = /\.(\w+)$/.exec(fileName || "");

      // Use 'image' for PDFs as Cloudinary treats them as images for processing
      const isPDF = uri.toLowerCase().endsWith('.pdf');
      const type = isPDF ? 'application/pdf' : (match ? `image/${match[1]}` : 'image/jpeg');

      // @ts-ignore - React Native FormData requires this special object
      formData.append("file", {
        uri: uri,
        name: fileName || "upload",
        type: type,
      });

      formData.append("upload_preset", uploadPreset);
      formData.append("folder", `warranty_app/${user.uid}/${folder}`);

      console.log(`[DEBUG] Cloudinary upload - uri: ${uri}, type: ${type}`);

      const response = await fetch(
        `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
        {
          method: "POST",
          body: formData,
        }
      );

      if (!response.ok) {
        const errorText = await response.text();
        console.warn("[DEBUG] Cloudinary error response:", response.status, errorText);
        throw new Error(`Cloudinary upload failed with status ${response.status}`);
      }

      const data = await response.json();

      if (data.error) {
        throw new Error(data.error.message);
      }

      console.log("[DEBUG] Cloudinary upload success:", data.secure_url);
      return data.secure_url;
    } catch (error: any) {
      console.warn("[DEBUG] Cloudinary upload exception:", error.message);
      // Return "UPLOAD_FAILED" but don't crash, so product can still be saved
      return "UPLOAD_FAILED";
    }
  },

  deleteProduct: async (id: string) => {
    await deleteDoc(doc(db, "products", id));

    // Also delete associated contacts
    const q = query(collection(db, "service_contacts"), where("product_id", "==", id));
    const querySnapshot = await getDocs(q);
    const deletePromises = querySnapshot.docs.map(d => deleteDoc(d.ref));
    await Promise.all(deletePromises);
  },

  updateProduct: async (
    id: string,
    updates: Partial<Product>,
    contact?: { phone?: string; email?: string; website?: string; address?: string },
  ) => {
    const productRef = doc(db, "products", id);
    await updateDoc(productRef, updates);

    if (contact) {
      const q = query(collection(db, "service_contacts"), where("product_id", "==", id));
      const querySnapshot = await getDocs(q);

      const contactData: any = {
        phone: contact.phone || "",
        email: contact.email || "",
        website: contact.website || "",
        address: contact.address || "",
      };

      if (updates.brand) {
        (contactData as any).manufacturer = updates.brand;
      }

      if (!querySnapshot.empty) {
        const contactRef = querySnapshot.docs[0].ref;
        await updateDoc(contactRef, contactData);
      } else {
        await addDoc(collection(db, "service_contacts"), {
          product_id: id,
          ...contactData,
        });
      }
    }

    // Get the updated product
    const updatedDoc = await getDoc(productRef);
    return { id: updatedDoc.id, ...updatedDoc.data() } as Product;
  },

  updateClaimStatus: async (id: string, claimFiled: boolean) => {
    const productRef = doc(db, "products", id);
    await updateDoc(productRef, { claim_filed: claimFiled });
  },
};
