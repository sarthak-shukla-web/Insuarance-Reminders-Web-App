// Excel quirk: dates can be Date objects (xlsx with cellDates:true),
// serial numbers (45000), or strings in any format. This handles all three.
export function normalizeDate(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;

  // Already a JS Date
  if (value instanceof Date && !isNaN(value.getTime())) {
    return value.toISOString().split("T")[0];
  }

  // Excel serial number (days since 1899-12-30)
  if (typeof value === "number") {
    const excelEpoch = new Date(Date.UTC(1899, 11, 30));
    const d = new Date(excelEpoch.getTime() + value * 86400000);
    return isNaN(d.getTime()) ? null : d.toISOString().split("T")[0];
  }

  // String — try DD-MM-YYYY, DD/MM/YYYY, YYYY-MM-DD
  if (typeof value === "string") {
    const s = value.trim();
    if (!s) return null;

    // ISO format passes through
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);

    // DD-MM-YYYY or DD/MM/YYYY
    const m = s.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})/);
    if (m) {
      const [, dd, mm, yyyy] = m;
      const iso = `${yyyy}-${mm.padStart(2, "0")}-${dd.padStart(2, "0")}`;
      const d = new Date(iso);
      return isNaN(d.getTime()) ? null : iso;
    }

    // Last resort: let JS try
    const d = new Date(s);
    return isNaN(d.getTime()) ? null : d.toISOString().split("T")[0];
  }

  return null;
}

// Normalize Indian phone numbers to E.164 (+91XXXXXXXXXX).
// Accepts: 9876543210, +91 98765 43210, 91-9876543210, etc.
export function normalizePhone(value: unknown): string | null {
  if (!value) return null;
  const digits = String(value).replace(/\D/g, "");
  if (!digits) return null;

  // Already has 91 prefix and is 12 digits total
  if (digits.length === 12 && digits.startsWith("91")) return `+${digits}`;
  // Bare 10-digit Indian mobile
  if (digits.length === 10 && /^[6-9]/.test(digits)) return `+91${digits}`;
  // 13 digits starting with 91 (rare)
  if (digits.length === 13 && digits.startsWith("91")) return `+${digits.slice(0, 12)}`;

  return null; // unrecognized format — skip rather than guess wrong
}

export function normalizeString(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const s = String(value).trim();
  return s === "" ? null : s;
}

export function normalizeNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : parseFloat(String(value).replace(/,/g, ""));
  return isNaN(n) ? null : n;
}

// Email: lowercase, trim, basic shape check.
export function normalizeEmail(value: unknown): string | null {
  const s = normalizeString(value);
  if (!s) return null;
  const lower = s.toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lower) ? lower : null;
}