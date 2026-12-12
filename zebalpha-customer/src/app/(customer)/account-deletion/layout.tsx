import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Account & Data Deletion — Zebquick (Zebquick: Quick fashion beauty) | ZebAlpha",
  description:
    "Official account and personal data deletion portal for the Zebquick (Zebquick: Quick fashion beauty) Android app (com.zebalpha.customer, Developer: Zebquick) and ZebAlpha marketplace.",
  alternates: {
    canonical: "https://zebalpha.shop/account-deletion",
  },
  openGraph: {
    title: "Account & Data Deletion — Zebquick & ZebAlpha",
    description:
      "Request complete deletion of your Zebquick (Zebquick: Quick fashion beauty) app and ZebAlpha account and associated personal data.",
    url: "https://zebalpha.shop/account-deletion",
    siteName: "Zebquick by ZebAlpha",
    type: "website",
  },
};

export default function AccountDeletionLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
