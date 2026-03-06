export interface Product {
  id: string;
  user_id: string;
  family_id?: string;
  name: string;
  brand: string;
  category: string;
  purchase_date: string;
  warranty_duration: number; // in months
  warranty_unit: "months" | "years";
  expiry_date: string;
  invoice_url?: string;
  warranty_card_url?: string;
  status?: "active" | "expiring_soon" | "expired";
  claim_filed?: boolean;
  created_at?: string;
  added_by_email?: string;
  added_by_name?: string;
}

export interface ServiceContact {
  id: string;
  product_id: string;
  manufacturer: string;
  phone?: string;
  email?: string;
  website?: string;
  notes?: string;
}

export interface UserProfile {
  uid: string;
  full_name: string;
  email: string;
  phone_number?: string;
  photo_url?: string;
  vault_pin_hash?: string;
}
