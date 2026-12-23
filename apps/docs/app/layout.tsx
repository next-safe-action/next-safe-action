import { RootProvider } from "fumadocs-ui/provider/next";
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import type { ReactNode } from "react";
import { UmamiScripts } from "@/components/analytics/umami-scripts";
import { OG_SIZE } from "@/lib/og-size";
import "./global.css";

const geist = Geist({ subsets: ["latin"], variable: "--font-geist" });
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono" });

const TITLE = "next-safe-action | Type safe, validated Server Actions for Next.js";

export const metadata: Metadata = {
	title: {
		template: "%s | next-safe-action",
		default: TITLE,
	},
	description: "Type safe Server Actions in your Next.js project.",
	metadataBase: new URL("https://next-safe-action.dev"),
	openGraph: {
		title: TITLE,
		description: "Type safe Server Actions in your Next.js project.",
		siteName: "next-safe-action",
		images: { url: "/og/image.png", ...OG_SIZE, alt: TITLE },
	},
	icons: {
		icon: [
			{ url: "/img/favicon-32x32.png", sizes: "32x32", type: "image/png" },
			{ url: "/img/favicon-16x16.png", sizes: "16x16", type: "image/png" },
		],
		shortcut: "/img/favicon.ico",
	},
};

export default function RootLayout({ children }: { children: ReactNode }) {
	return (
		<html lang="en" className={`${geist.variable} ${geistMono.variable}`} suppressHydrationWarning>
			<body className="flex min-h-screen flex-col">
				<RootProvider>{children}</RootProvider>
				<UmamiScripts />
			</body>
		</html>
	);
}
