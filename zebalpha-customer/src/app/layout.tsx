import { Geist, Geist_Mono, Outfit } from "next/font/google";
import Script from "next/script";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const outfit = Outfit({
  subsets: ["latin"],
  variable: "--font-outfit",
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata = {
  metadataBase: new URL("https://zebalpha.shop"),
  title: {
    default: "ZebAlpha | Indian E-Commerce Marketplace",
    template: "%s | ZebAlpha"
  },
  description: "ZebAlpha is an Indian e-commerce marketplace connecting customers with sellers and growing businesses across India. Founded in Kolkata, West Bengal, ZebAlpha is focused on making online shopping and online selling more accessible, transparent, and trustworthy.",
  keywords: [
    "ZebAlpha",
    "ZebAlpha ecommerce",
    "ZebAlpha India",
    "ZebAlpha marketplace",
    "ZebAlpha Kolkata",
    "ZebAlpha seller",
    "zebalpha.shop",
    "sell on ZebAlpha",
    "Indian e-commerce marketplace"
  ],
  alternates: {
    canonical: "https://zebalpha.shop"
  },
  icons: {
    icon: "/official-logo.png",
    shortcut: "/official-logo.png",
    apple: "/official-logo.png",
  },
};

import { QueryProvider } from "@/providers/QueryProvider";
import { AppLaunchSplashController } from "@/components/AppLaunchSplashController";
import { AndroidZebQuickDefaultRouter } from "@/components/AndroidZebQuickDefaultRouter";
import { InfluencerRefTracker } from "@/components/marketing/InfluencerRefTracker";
import { FriendReferralTracker } from "@/components/marketing/FriendReferralTracker";

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} ${outfit.variable} h-full antialiased is-official-theme`}
    >
      <head>
        <link rel="preload" as="image" href="/official-logo.png" fetchPriority="high" />

        {/* Google Tag Manager */}
        <Script id="google-tag-manager" strategy="lazyOnload">
          {`
            (function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
            new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
            j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
            'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
            })(window,document,'script','dataLayer','GTM-N8D7FHNT');
          `}
        </Script>
        {/* End Google Tag Manager */}

        {/* Consolidated Google Analytics (gtag.js) */}
        <Script
          async
          src="https://www.googletagmanager.com/gtag/js?id=G-GL1GQW4EN3"
          strategy="lazyOnload"
        />
        <Script id="google-analytics-gtag" strategy="lazyOnload">
          {`
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('js', new Date());

            gtag('config', 'G-GL1GQW4EN3');
            gtag('config', 'G-5RNS8TDRG5');
          `}
        </Script>

        {/* Preload Official ZebQuick App Launch Wordmark & ZebAlpha Switcher Orb */}
        <link rel="preload" as="image" href="/zebquick-wordmark.png" />
        <link rel="preload" as="image" href="/zebalpha-orb-logo.png" />

        {/* Android Native Theme & Onboarding Zero-Flash Guard (Website shows zero splash) */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  var root = document.documentElement;
                  var ua = navigator.userAgent || "";
                  var isWebViewUa = ua.indexOf("Android") !== -1 && ua.indexOf("Version/") !== -1 && ua.indexOf("Chrome/") === -1;
                  var isNative = !!(window.Capacitor || ua.indexOf("ZEBALPHA_ANDROID_APP") !== -1 || ua.indexOf("Capacitor") !== -1 || ua.indexOf("; wv") !== -1 || isWebViewUa || window.location.search.indexOf("view=app") !== -1);
                  if (isNative) {
                    root.classList.remove("dark");
                    root.classList.add("is-android-app");
                    var splashPlayed = false;
                    try { splashPlayed = sessionStorage.getItem("zebquick_launch_splash_v4_played") === "1"; } catch(e) {}
                    if (!splashPlayed) {
                      root.classList.add("zebalpha-app-hydrating");
                      root.style.backgroundColor = "#FC5C2A";
                      setTimeout(function() {
                        root.classList.remove("zebalpha-app-hydrating");
                        root.style.backgroundColor = "#FFFFFF";
                      }, 2200);
                    } else {
                      root.style.backgroundColor = "#FFFFFF";
                    }
                    var langDone = localStorage.getItem("zebalpha_onboarding_language_completed") === "true";
                    var guest = localStorage.getItem("zebalpha_onboarding_guest_mode") === "true";
                    var fullDone = localStorage.getItem("zebalpha_onboarding_completed") === "true";
                    if (!langDone || (!fullDone && !guest)) {
                      root.classList.add("zebalpha-onboarding-pending");
                    }
                  }
                } catch(e) {}
              })();
            `,
          }}
        />
      </head>
      <body suppressHydrationWarning className="min-h-full font-sans bg-[#FFFFFF] text-[#111111] overflow-x-hidden is-official-theme">
        {/* Google Tag Manager (noscript) */}
        <noscript>
          <iframe
            src="https://www.googletagmanager.com/ns.html?id=GTM-N8D7FHNT"
            height="0"
            width="0"
            style={{ display: "none", visibility: "hidden" }}
          />
        </noscript>
        {/* End Google Tag Manager (noscript) */}

        <QueryProvider>
          <InfluencerRefTracker />
          <FriendReferralTracker />
          <AndroidZebQuickDefaultRouter />
          <AppLaunchSplashController />
          {children}
        </QueryProvider>
      </body>
    </html>
  );
}
