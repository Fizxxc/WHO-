import "./globals.css";

export const metadata = {
  title: "Nusantara Live Game",
  description: "Game interaktif untuk live stream",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
