import { z } from 'zod';

export const CITIES = ['Ahmedabad', 'Mumbai', 'Delhi', 'Bengaluru', 'Pune', 'Hyderabad', 'Chennai', 'Kolkata', 'Jaipur', 'Surat', 'Vadodara', 'Other'] as const;
export const ORG_TYPES = { individual: 'Individual', ngo: 'NGO', restaurant: 'Restaurant', caterer: 'Caterer', canteen: 'Hostel or canteen', other: 'Other' } as const;
export const EVENT_TYPES = { wedding: 'Wedding', party: 'Party', restaurant: 'Restaurant', caterer: 'Caterer', home: 'Home', canteen: 'Canteen', other: 'Other' } as const;
export const CATEGORIES = { meal: 'Full meal', snacks: 'Snacks', sweets: 'Sweets', bakery: 'Bakery', beverages: 'Beverages', other: 'Other' } as const;
export const DIETS = { veg: 'Veg', non_veg: 'Non veg' } as const;
export const REPORT_REASONS = { unsafe: 'Looks unsafe', spoiled: 'Spoiled food', spam: 'Spam or fake', wrong_location: 'Wrong location' } as const;
export const SAFETY = ['Kept covered and clean', 'Cooked within the time I gave', 'Allergens listed in the description'] as const;
export const ALL_SAFETY = (1 << SAFETY.length) - 1;
export const KG_PER_SERVING = 0.4;

const keys = <T extends Record<string, string>>(o: T) => Object.keys(o) as [keyof T & string, ...(keyof T & string)[]];
const text = (min: number, max: number) => z.string().trim().transform((s) => s.replace(/<[^>]*>/g, '')).pipe(z.string().min(min).max(max));
const phone = z.string().trim().transform((s) => s.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '')).pipe(z.string().regex(/^[6-9]\d{9}$/, 'Enter a 10 digit mobile number'));
const password = z.string().min(8, 'Use at least 8 characters').max(72);

export const signupSchema = z.object({
  name: text(2, 60),
  email: z.string().trim().toLowerCase().email('Enter a valid email'),
  password,
  phone,
  org_type: z.enum(keys(ORG_TYPES)),
  org_name: text(0, 80).optional(),
  city: z.enum(CITIES),
}).refine((d) => d.password.toLowerCase() !== d.email, { path: ['password'], message: 'Password cannot be your email' });

export const loginSchema = z.object({ email: z.string().trim().toLowerCase().email('Enter a valid email'), password: z.string().min(1, 'Enter your password') });
export const profileSchema = z.object({
  name: text(2, 60), phone, org_type: z.enum(keys(ORG_TYPES)), org_name: text(0, 80).optional(), city: z.enum(CITIES), avatar_photo_id: z.string().nullable().optional(),
});
export const passwordSchema = z.object({ current: z.string().min(1), next: password });
export const resetSchema = z.object({ token: z.string().min(10), password });

export const listingSchema = z.object({
  title: text(3, 80),
  event_type: z.enum(keys(EVENT_TYPES)),
  description: text(0, 500).default(''),
  diet: z.enum(keys(DIETS)),
  category: z.enum(keys(CATEGORIES)),
  servings: z.coerce.number().int().min(1).max(2000),
  safety_checks: z.number().int().refine((n) => n === ALL_SAFETY, 'Please confirm all three safety checks'),
  cooked_at: z.number().int(),
  expires_at: z.number().int(),
  photo_id: z.string().min(1, 'Add a photo'),
  address: text(5, 200),
  area: text(0, 80).default(''),
  city: z.enum(CITIES),
  lat: z.number().min(6).max(37.5),
  lng: z.number().min(68).max(97.5),
  contact_phone: phone,
  pickup_notes: text(0, 200).optional(),
});

export const requestSchema = z.object({ pickup_at: z.number().int(), note: text(0, 200).optional(), phone });
export const reasonSchema = z.object({ reason: text(5, 200) });
export const optionalReasonSchema = z.object({ reason: text(0, 200).optional() });
export const reportSchema = z.object({ reason: z.enum(keys(REPORT_REASONS)), details: text(0, 300).optional() });
export const contactSchema = z.object({ name: text(2, 60), email: z.string().trim().email('Enter a valid email'), topic: text(2, 60), message: text(10, 1000) });

export type Me = { id: string; name: string; email: string; phone: string; org_type: keyof typeof ORG_TYPES; org_name: string | null; city: string; avatar_photo_id: string | null; is_demo: number };
export type ListingStatus = 'available' | 'reserved' | 'picked_up' | 'expired' | 'removed';
export type RequestStatus = 'requested' | 'accepted' | 'rejected' | 'cancelled' | 'picked_up' | 'expired';
export type ListingCard = {
  id: string; title: string; diet: keyof typeof DIETS; category: keyof typeof CATEGORIES; event_type: keyof typeof EVENT_TYPES; servings: number;
  cooked_at: number; expires_at: number; created_at: number; status: ListingStatus; photo_id: string | null; area: string; city: string;
  lat: number; lng: number; donor_name: string; distance_km?: number; pending_count?: number;
};
