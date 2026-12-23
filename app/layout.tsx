import type { Metadata, Viewport } from "next";
import "./globals.css";
import App from "../src/App";
export const viewport: Viewport = { themeColor: "#691632" };
export const metadata: Metadata = {
  title: {
    default: "Micro SC · Líneas de Santa Cruz",
    template: "%s · Micro SC",
  },
  description:
    "Recorridos, horarios, tarifas y estado de los micros de Santa Cruz de la Sierra. Datos de demostración.",
  icons: { icon: "/favicon.svg?v=vino" },
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es-BO">
      <body>
        <App>{children}</App>
      </body>
    </html>
  );
}
