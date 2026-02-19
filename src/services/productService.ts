import { supabase } from "./supabase";
import { Product, ServiceContact } from "../types";
import * as FileSystem from "expo-file-system/legacy";
import { decode } from "base64-arraybuffer";

export const productService = {
  getProducts: async () => {
    const { data, error } = await supabase
      .from("products")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      throw error;
    }

    return data as Product[];
  },

  getProductById: async (id: string) => {
    const { data, error } = await supabase
      .from("products")
      .select(
        `
        *,
        service_contacts (*)
      `,
      )
      .eq("id", id)
      .single();

    if (error) {
      throw error;
    }

    return data as Product & { service_contacts?: ServiceContact[] };
  },

  addProduct: async (
    product: Omit<Product, "id" | "created_at" | "user_id">,
    contact?: { phone?: string; website?: string; address?: string },
  ) => {
    // 1. Insert Product (using dummy User ID)
    const { data: productData, error: productError } = await supabase
      .from("products")
      .insert([
        {
          ...product,
          user_id: "00000000-0000-0000-0000-000000000000",
        },
      ])
      .select()
      .single();

    if (productError) {
      throw productError;
    }

    // 2. Insert Service Contact if provided
    if (contact && (contact.phone || contact.website || contact.address)) {
      const { error: contactError } = await supabase
        .from("service_contacts")
        .insert([
          {
            product_id: productData.id,
            manufacturer: product.brand, // Default manufacturer to brand
            phone: contact.phone,
            website: contact.website,
            address: contact.address,
          },
        ]);

      if (contactError) {
        console.error("Error saving contact:", contactError);
        // Don't throw, product was saved
      }
    }

    return productData as Product;
  },

  uploadImage: async (uri: string, bucket: "invoices" | "warranties") => {
    try {
      const fileExt = uri.split(".").pop();
      // Use dummy ID for file path
      const fileName = `anonymous/${Date.now()}.${fileExt}`;
      const filePath = `${fileName}`;

      const base64 = await FileSystem.readAsStringAsync(uri, {
        encoding: "base64",
      });

      const { data, error } = await supabase.storage
        .from(bucket)
        .upload(filePath, decode(base64), {
          contentType: `image/${fileExt}`,
        });

      if (error) {
        throw error;
      }

      const {
        data: { publicUrl },
      } = supabase.storage.from(bucket).getPublicUrl(filePath);

      return publicUrl;
    } catch (error) {
      console.error("Error uploading image:", error);
      throw error;
    }
  },

  deleteProduct: async (id: string) => {
    const { error } = await supabase.from("products").delete().eq("id", id);

    if (error) {
      throw error;
    }
  },

  updateProduct: async (
    id: string,
    updates: Partial<Product>,
    contact?: { phone?: string; website?: string; address?: string },
  ) => {
    const { data, error } = await supabase
      .from("products")
      .update(updates)
      .eq("id", id)
      .select()
      .single();

    if (error) {
      throw error;
    }

    if (contact) {
      // Check if contact exists
      const { data: existingContact } = await supabase
        .from("service_contacts")
        .select("id")
        .eq("product_id", id)
        .maybeSingle(); // Use maybeSingle to avoid error if not found

      const contactData = {
        phone: contact.phone,
        website: contact.website,
        address: contact.address,
      };

      // Only include manufacturer if brand is provided in updates
      if (updates.brand) {
        (contactData as any).manufacturer = updates.brand;
      }

      if (existingContact) {
        await supabase
          .from("service_contacts")
          .update(contactData)
          .eq("product_id", id);
      } else {
        await supabase.from("service_contacts").insert([
          {
            product_id: id,
            ...contactData,
          },
        ]);
      }
    }

    return data as Product;
  },
};
