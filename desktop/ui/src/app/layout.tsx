import type { Metadata, Viewport } from "next";
import { Cairo, Readex_Pro, Geist_Mono } from "next/font/google";
import "./globals.css";
import { cn } from "cn";
import { getLocale } from "next-intl/server";
import { Providers } from "@/shared/providers";

const cairo = Cairo({
  subsets: ["arabic", "latin"],
  variable: "--font-cairo",
  weight: ["400", "600", "700", "800"],
  display: "swap",
});

const readexPro = Readex_Pro({
  subsets: ["arabic", "latin"],
  variable: "--font-readex",
  weight: ["600", "700"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: "#0B7B5E",
  width: "device-width",
  initialScale: 1,
};

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const isArabic = locale === "ar";

  const title = isArabic
    ? "د. عمرو | عيادة الباطنة العامة وأمراض الكلى"
    : "Dr. Amr | Internal Medicine & Nephrology Clinic";

  const description = isArabic
    ? "عيادة د. عمرو للباطنة العامة وأمراض الكلى - تشخيص ومتابعة أمراض الكلى والضغط والسكري وفحص السونار الدقيق. احجز موعدك الآن عبر واتساب."
    : "Dr. Amr Internal Medicine & Nephrology Clinic - Comprehensive kidney, hypertension, diabetes care and abdominal ultrasound diagnostics. Book via WhatsApp.";

  return {
    title,
    description,
    keywords: isArabic
      ? [
          "د. عمرو",
          "دكتور باطنة وكلى",
          "عيادة أمراض الكلى",
          "متابعة القصور الكلوي",
          "علاج الضغط والسكري",
          "سونار البطن والكلى",
          "عيادة باطنة",
          "حجز كشف باطنة وكلى",
        ]
      : [
          "Dr. Amr",
          "Nephrology Clinic",
          "Internal Medicine",
          "Chronic Kidney Disease",
          "Renal Ultrasound",
          "Hypertension & Diabetes Care",
          "Nephrologist",
          "Internal Medicine Doctor",
        ],
    authors: [{ name: "د. عمرو" }],
    creator: "د. عمرو",
    publisher: "د. عمرو",
    formatDetection: {
      telephone: true,
      email: true,
      address: true,
    },
    openGraph: {
      type: "website",
      locale: isArabic ? "ar_EG" : "en_US",
      url: "/",
      title,
      description,
      siteName: isArabic ? "عيادة د. عمرو للباطنة والكلى" : "Dr. Amr Internal Medicine & Nephrology Clinic",
      images: [
        {
          url: "/profile-doctor.png",
          width: 1008,
          height: 1420,
          alt: title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: ["/profile-doctor.png"],
    },
    icons: {
      icon: "/favicon.ico",
    },
  };
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const locale = await getLocale();

  return (
    <html
      lang={locale}
      dir={locale === "ar" ? "rtl" : "ltr"}
      className={cn("h-full", "antialiased", cairo.variable, readexPro.variable, "font-sans", geistMono.variable)}
    >
      <body className="min-h-full flex flex-col" dir={locale === "ar" ? "rtl" : "ltr"}>
        <Providers locale={locale}>{children}</Providers>
      </body>
    </html>
  );
}
