import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  JAVA_INT_MAX,
  bookSchema, bookUpdateSchema,
  emailSchema,
  genreSchema,
  isIsoDate,
  loginSchema,
  otpSchema,
  passwordSchema,
  phoneRegistrationSchema,
  phoneSchema,
  registerSchema,
} from "./validation";

/** First issue message for a failed parse, or null when the value is valid. */
function firstError(schema: { safeParse: (v: unknown) => { success: boolean; error?: { issues: Array<{ message: string; path: PropertyKey[] }> } } }, value: unknown) {
  const r = schema.safeParse(value);
  return r.success ? null : (r.error?.issues[0]?.message ?? "invalid");
}

function errorsFor(schema: typeof bookSchema | typeof genreSchema, value: unknown) {
  const r = schema.safeParse(value);
  if (r.success) return {};
  const out: Record<string, string> = {};
  for (const issue of r.error.issues) out[String(issue.path[0])] ??= issue.message;
  return out;
}

describe("otpSchema (@Pattern \\d{6})", () => {
  it.each(["123456", "000000"])("accepts %s", (v) => expect(firstError(otpSchema, v)).toBeNull());
  it.each(["12345", "1234567", "12a456", " 123456", ""])("rejects %j", (v) =>
    expect(firstError(otpSchema, v)).toBe("Enter the 6-digit code"),
  );
});

describe("emailSchema (@NotBlank @Email @Size(max=254))", () => {
  it("trims and accepts a normal address", () => {
    expect(emailSchema.parse("  alice@donrifa.test ")).toBe("alice@donrifa.test");
  });
  it("requires a value", () => expect(firstError(emailSchema, "   ")).toBe("Email is required"));
  it("rejects malformed addresses", () => expect(firstError(emailSchema, "alice@")).toBe("Enter a valid email address"));
  it("rejects more than 254 characters", () => {
    const long = `${"a".repeat(250)}@x.io`;
    expect(firstError(emailSchema, long)).toBe("Email must not exceed 254 characters");
  });
});

describe("passwordSchema (@NotBlank @Size(min=8, max=72))", () => {
  it("accepts 8 and 72 characters", () => {
    expect(firstError(passwordSchema, "a".repeat(8))).toBeNull();
    expect(firstError(passwordSchema, "a".repeat(72))).toBeNull();
  });
  it("rejects 7 and 73 characters", () => {
    expect(firstError(passwordSchema, "a".repeat(7))).toBe("Use at least 8 characters");
    expect(firstError(passwordSchema, "a".repeat(73))).toBe("Use 72 characters or fewer");
  });
  it("rejects a password of only spaces, which @NotBlank refuses", () => {
    expect(firstError(passwordSchema, " ".repeat(10))).toBe("A password can't be only spaces");
  });
  it("keeps surrounding spaces (passwords are not trimmed)", () => {
    expect(passwordSchema.parse("  secret12  ")).toBe("  secret12  ");
  });
});

describe("loginSchema (@NotBlank on both fields)", () => {
  it("trims the identifier but not the password", () => {
    expect(loginSchema.parse({ usernameOrEmail: " alice ", password: " pw " })).toEqual({
      usernameOrEmail: "alice",
      password: " pw ",
    });
  });
  it("rejects blank values", () => {
    const r = loginSchema.safeParse({ usernameOrEmail: "  ", password: "   " });
    expect(r.success).toBe(false);
    expect(r.error?.issues.map((i) => i.message)).toEqual(["Enter your username or email", "Enter your password"]);
  });
});

describe("phoneSchema (RegisterPhoneRequest @Pattern ^[0-9]{6,15}$)", () => {
  it.each(["123456", "912345678", "123456789012345"])("accepts %s", (v) => expect(firstError(phoneSchema, v)).toBeNull());
  it.each(["12345", "1234567890123456", "+351912345678", "912 345 678"])("rejects %j", (v) =>
    expect(firstError(phoneSchema, v)).not.toBeNull(),
  );
});

describe("registerSchema (RegisterRequest)", () => {
  const valid = {
    fullName: "Rui Costa",
    username: "rui_costa",
    email: "rui@donrifa.test",
    password: "Readme@123",
    countryIso: "PT",
    phone: "912345678",
  };

  it("accepts a complete registration", () => expect(registerSchema.safeParse(valid).success).toBe(true));

  it.each([
    ["fullName", "R", "Full name must be 2–100 characters"],
    ["fullName", "x".repeat(101), "Full name must be 2–100 characters"],
    ["username", "ab", "Username must be 3–20 characters"],
    ["username", "a".repeat(21), "Username must be 3–20 characters"],
    ["username", "rui-costa", "Use only letters, numbers and underscores"],
    ["countryIso", "", "Choose a country"],
  ])("rejects %s = %j", (field, value, message) => {
    const r = registerSchema.safeParse({ ...valid, [field]: value });
    expect(r.success).toBe(false);
    expect(r.error?.issues.find((i) => i.path[0] === field)?.message).toBe(message);
  });

  it("phone registration needs a country and a 6–15 digit number", () => {
    expect(phoneRegistrationSchema.safeParse({ countryIso: "IN", phone: "9876543210" }).success).toBe(true);
    expect(phoneRegistrationSchema.safeParse({ countryIso: "", phone: "98765" }).success).toBe(false);
  });
});

describe("isIsoDate", () => {
  it.each(["2024-05-01", "2000-02-29", "1999-12-31"])("accepts %s", (v) => expect(isIsoDate(v)).toBe(true));
  it.each(["2023-02-29", "2024-13-01", "2024-00-10", "2024-04-31", "01/02/2003", "2024-5-1", "2024-05-01T00:00", ""])(
    "rejects %j",
    (v) => expect(isIsoDate(v)).toBe(false),
  );
});

describe("bookSchema (CreateBookRequest)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 27, 12, 0, 0));
  });
  afterEach(() => vi.useRealTimers());

  const valid = {
    isbn: "9780141439518",
    title: "Pride and Prejudice",
    author: "Jane Austen",
    genreId: 1,
    publisher: "",
    publishedDate: "2002-12-31",
    language: "English",
    pages: 480,
    description: "A witty study of manners.",
    totalCopies: 4,
    availableCopies: 3,
    price: 12.5,
    coverImageUrl: "",
  };

  it("accepts a complete book", () => expect(errorsFor(bookSchema, valid)).toEqual({}));

  it("accepts ISBN-10 with a check digit X and ISBN-13", () => {
    expect(errorsFor(bookSchema, { ...valid, isbn: "080442957X" })).toEqual({});
    expect(errorsFor(bookSchema, { ...valid, isbn: "9781234567897" })).toEqual({});
  });

  it.each(["978-0141439518", "12345", "97801414395189", "080442957x"])("rejects ISBN %j", (isbn) => {
    expect(errorsFor(bookSchema, { ...valid, isbn }).isbn).toBe("Use ISBN-10 or ISBN-13 digits, without hyphens");
  });

  it("requires an ISBN", () => expect(errorsFor(bookSchema, { ...valid, isbn: "  " }).isbn).toBe("ISBN is required"));

  it("enforces title and author lengths after trimming", () => {
    expect(errorsFor(bookSchema, { ...valid, title: " A " }).title).toBe("Title must be 2–200 characters");
    expect(errorsFor(bookSchema, { ...valid, title: "x".repeat(201) }).title).toBe("Title must be 2–200 characters");
    expect(errorsFor(bookSchema, { ...valid, author: "x".repeat(151) }).author).toBe("Author must be 2–150 characters");
  });

  it("requires a genre", () => {
    expect(errorsFor(bookSchema, { ...valid, genreId: undefined }).genreId).toBe("Choose a genre");
    expect(errorsFor(bookSchema, { ...valid, genreId: Number.NaN }).genreId).toBe("Choose a genre");
  });

  it("allows today but not tomorrow (@PastOrPresent)", () => {
    expect(errorsFor(bookSchema, { ...valid, publishedDate: "2026-11-27" })).toEqual({});
    expect(errorsFor(bookSchema, { ...valid, publishedDate: "2026-11-28" }).publishedDate).toBe(
      "Published date can't be in the future",
    );
  });

  it("rejects dates that Jackson can't read as a LocalDate", () => {
    expect(errorsFor(bookSchema, { ...valid, publishedDate: "01/02/2003" }).publishedDate).toBe(
      "Use a real date in the YYYY-MM-DD format",
    );
  });

  it("enforces page bounds (@Min(1) @Max(100000))", () => {
    expect(errorsFor(bookSchema, { ...valid, pages: 0 }).pages).toBe("Pages must be at least 1");
    expect(errorsFor(bookSchema, { ...valid, pages: 100001 }).pages).toBe("Pages cannot exceed 100,000");
    expect(errorsFor(bookSchema, { ...valid, pages: 12.5 }).pages).toBe("Pages must be a whole number");
    expect(errorsFor(bookSchema, { ...valid, pages: Number.NaN }).pages).toBe("Pages is required");
  });

  it("enforces description length (10–2000)", () => {
    expect(errorsFor(bookSchema, { ...valid, description: "too short" }).description).toBe(
      "Description must be 10–2,000 characters",
    );
    expect(errorsFor(bookSchema, { ...valid, description: "x".repeat(2001) }).description).toBe(
      "Description must be 10–2,000 characters",
    );
  });

  it("needs at least one copy and no negative availability", () => {
    expect(errorsFor(bookSchema, { ...valid, totalCopies: 0 }).totalCopies).toBe("Total copies must be at least 1");
    // …but one already in the catalogue may have lost every copy.
    expect(errorsFor(bookUpdateSchema, { ...valid, totalCopies: 0, availableCopies: 0 })).toEqual({});
    expect(errorsFor(bookUpdateSchema, { ...valid, totalCopies: 0, availableCopies: 1 })).toHaveProperty("availableCopies");
    expect(errorsFor(bookSchema, { ...valid, availableCopies: -1 }).availableCopies).toBe(
      "Available copies must be at least 0",
    );
  });

  it("caps integer fields at Java's Integer.MAX_VALUE", () => {
    expect(errorsFor(bookSchema, { ...valid, totalCopies: JAVA_INT_MAX, availableCopies: 1 })).toEqual({});
    expect(errorsFor(bookSchema, { ...valid, totalCopies: JAVA_INT_MAX + 1 }).totalCopies).toMatch(/cannot exceed/);
  });

  it("puts the copies cross-check on availableCopies (@AssertTrue isAvailableCopiesValid)", () => {
    expect(errorsFor(bookSchema, { ...valid, totalCopies: 2, availableCopies: 3 })).toEqual({
      availableCopies: "Available copies can't exceed total copies",
    });
  });

  it("validates price (@DecimalMin exclusive 0, @Digits(10, 2))", () => {
    expect(errorsFor(bookSchema, { ...valid, price: 0 }).price).toBe("Price must be greater than 0");
    expect(errorsFor(bookSchema, { ...valid, price: 0.01 })).toEqual({});
    expect(errorsFor(bookSchema, { ...valid, price: 9999999999.99 })).toEqual({});
    expect(errorsFor(bookSchema, { ...valid, price: 18.505 }).price).toBe("Use up to 10 digits and 2 decimal places");
    expect(errorsFor(bookSchema, { ...valid, price: 12345678901 }).price).toBe("Use up to 10 digits and 2 decimal places");
  });

  it("limits optional text and requires http(s) cover URLs", () => {
    expect(errorsFor(bookSchema, { ...valid, publisher: "x".repeat(151) }).publisher).toBe(
      "Publisher must not exceed 150 characters",
    );
    expect(errorsFor(bookSchema, { ...valid, coverImageUrl: "ftp://covers/x.jpg" }).coverImageUrl).toBe(
      "Use a full http(s) URL",
    );
    expect(errorsFor(bookSchema, { ...valid, coverImageUrl: "https://covers.test/x.jpg" })).toEqual({});
    expect(errorsFor(bookSchema, { ...valid, coverImageUrl: `https://x.test/${"a".repeat(490)}` }).coverImageUrl).toBe(
      "Cover image URL must not exceed 500 characters",
    );
  });

  it("requires a language of at most 50 characters", () => {
    expect(errorsFor(bookSchema, { ...valid, language: " " }).language).toBe("Language is required");
    expect(errorsFor(bookSchema, { ...valid, language: "x".repeat(51) }).language).toBe(
      "Language must not exceed 50 characters",
    );
  });
});

describe("genreSchema (GenreRequest)", () => {
  const valid = { code: "DRAMA", name: "Drama", description: "", displayOrder: 0, active: true, parentGenreId: null };

  it("accepts a top-level genre and a sub-genre", () => {
    expect(errorsFor(genreSchema, valid)).toEqual({});
    expect(errorsFor(genreSchema, { ...valid, parentGenreId: 3 })).toEqual({});
  });

  it.each(["drama", "DRA MA", "DRAMA!"])("rejects code %j (uppercase letters, digits, - and _ only)", (code) => {
    expect(errorsFor(genreSchema, { ...valid, code }).code).toBe("Use uppercase letters, numbers, hyphens or underscores");
  });

  it("limits code to 30 characters and name to 2–100", () => {
    expect(errorsFor(genreSchema, { ...valid, code: "A".repeat(31) }).code).toBe("Code cannot exceed 30 characters");
    expect(errorsFor(genreSchema, { ...valid, name: "D" }).name).toBe("Name must be 2–100 characters");
  });

  it("limits description to 500 characters", () => {
    expect(errorsFor(genreSchema, { ...valid, description: "x".repeat(501) }).description).toBe(
      "Description cannot exceed 500 characters",
    );
  });

  it("needs a non-negative whole display order", () => {
    expect(errorsFor(genreSchema, { ...valid, displayOrder: -1 }).displayOrder).toBe("Display order can't be negative");
    expect(errorsFor(genreSchema, { ...valid, displayOrder: 1.5 }).displayOrder).toBe("Display order must be a whole number");
    expect(errorsFor(genreSchema, { ...valid, displayOrder: JAVA_INT_MAX + 1 }).displayOrder).toBe(
      "Display order is too large",
    );
  });

  it("rejects a non-positive parent id", () => {
    expect(errorsFor(genreSchema, { ...valid, parentGenreId: 0 }).parentGenreId).toBeDefined();
  });
});
