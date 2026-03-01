import { supabase } from "./supabase";
import { Product, ServiceContact } from "../types";
import * as FileSystem from "expo-file-system/legacy";

export const productService = {
  getProducts: async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error("No authenticated user");

    const { data, error } = await supabase
      .from("products")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      throw error;
    }

    // Append added_by_email for products that belong to other family members
    const productsWithEmails = await Promise.all(
      data.map(async (product) => {
        // If it's the current user's product, no need to show "Added by"
        if (product.user_id === user.id) {
          return product;
        }

        const { data: emailData, error: emailError } = await supabase
          .rpc('get_user_email', { target_user_id: product.user_id });

        console.log(`Email check for ${product.id} / ${product.user_id}:`, { emailData, emailError });

        const added_by_email = (emailError || !emailData) ? "Family Member" : emailData;
        return { ...product, added_by_email };
      })
    );

    return productsWithEmails as (Product & { added_by_email?: string })[];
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
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error("No authenticated user");

    // 1. Insert Product (using actual User ID)
    const { data: productData, error: productError } = await supabase
      .from("products")
      .insert([
        {
          ...product,
          user_id: user.id,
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
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("No authenticated user");

      const fileExt = uri.split(".").pop();
      // Use user ID for file path for organization and security
      const fileName = `${user.id}/${Date.now()}.${fileExt}`;
      const filePath = `${fileName}`;

      let contentType = `image/${fileExt}`;
      if (fileExt?.toLowerCase() === "pdf") {
        contentType = "application/pdf";
      }

      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("No active session");

      const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL || "";
      const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || "";

      const uploadUrl = `${supabaseUrl}/storage/v1/object/${bucket}/${filePath}`;

      const result = await FileSystem.uploadAsync(uploadUrl, uri, {
        httpMethod: 'POST',
        uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          apikey: supabaseAnonKey,
          "Content-Type": contentType,
        },
      });

      if (result.status < 200 || result.status >= 300) {
        throw new Error(`Upload failed with status: ${result.status} - ${result.body}`);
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
