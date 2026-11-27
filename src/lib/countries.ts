/**
 * Country list for phone registration.
 * `dial` must match the backend pattern ^\+[1-9]\d{0,3}$ and `iso` is sent as `countrySortCode` (2–3 chars).
 */
export interface Country {
  name: string;
  iso: string;
  dial: string;
}

export const COUNTRIES: Country[] = [
  { name: "India", iso: "IN", dial: "+91" },
  { name: "United States", iso: "US", dial: "+1" },
  { name: "United Kingdom", iso: "GB", dial: "+44" },
  { name: "Canada", iso: "CA", dial: "+1" },
  { name: "Australia", iso: "AU", dial: "+61" },
  { name: "Germany", iso: "DE", dial: "+49" },
  { name: "France", iso: "FR", dial: "+33" },
  { name: "Spain", iso: "ES", dial: "+34" },
  { name: "Italy", iso: "IT", dial: "+39" },
  { name: "Netherlands", iso: "NL", dial: "+31" },
  { name: "Ireland", iso: "IE", dial: "+353" },
  { name: "Sweden", iso: "SE", dial: "+46" },
  { name: "Switzerland", iso: "CH", dial: "+41" },
  { name: "Singapore", iso: "SG", dial: "+65" },
  { name: "United Arab Emirates", iso: "AE", dial: "+971" },
  { name: "Saudi Arabia", iso: "SA", dial: "+966" },
  { name: "Japan", iso: "JP", dial: "+81" },
  { name: "South Korea", iso: "KR", dial: "+82" },
  { name: "China", iso: "CN", dial: "+86" },
  { name: "Brazil", iso: "BR", dial: "+55" },
  { name: "Mexico", iso: "MX", dial: "+52" },
  { name: "Puerto Rico", iso: "PR", dial: "+1" },
  { name: "Dominican Republic", iso: "DO", dial: "+1" },
  { name: "South Africa", iso: "ZA", dial: "+27" },
  { name: "Nigeria", iso: "NG", dial: "+234" },
  { name: "Kenya", iso: "KE", dial: "+254" },
  { name: "Bangladesh", iso: "BD", dial: "+880" },
  { name: "Pakistan", iso: "PK", dial: "+92" },
  { name: "Sri Lanka", iso: "LK", dial: "+94" },
  { name: "Nepal", iso: "NP", dial: "+977" },
  { name: "New Zealand", iso: "NZ", dial: "+64" },
];

export function findCountry(iso: string | null | undefined) {
  return COUNTRIES.find((c) => c.iso === iso);
}
