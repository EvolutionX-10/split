import type { Metadata, Viewport } from "next";
import PWAProvider from "@/components/providers/serwist";
import "./globals.css";
import { Inter } from "next/font/google";
import { cn } from "@/lib/utils";
import { Suspense } from "react";
import FunkyLoader from "@/components/funky-loader";

const inter = Inter({ subsets: ["latin"], variable: "--font-sans" });

export const viewport: Viewport = {
	themeColor: "#09090b",
	width: "device-width",
	initialScale: 1,
};

export const metadata: Metadata = {
	title: "Split",
	description: "Split expenses with friends",
	manifest: "/manifest.webmanifest",
	appleWebApp: {
		capable: true,
		statusBarStyle: "black-translucent",
		title: "Split",
	},
	icons: {
		apple: "/icons/icon-192.png",
	},
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
	return (
		<html lang="en" className={cn("dark font-sans", inter.variable)}>
			<body>
				<PWAProvider>
					<a href="#main-content" className="skip-link">
						Skip to content
					</a>
					<Suspense fallback={<FunkyLoader />}>{children}</Suspense>
				</PWAProvider>
			</body>
		</html>
	);
}
