export const metadata = {
  title: "Stifyy Trading",
  description: "Bursă & Crypto Simulator - Stifyy Trading",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ro">
      <body>
        <header className="p-4 bg-neutral-800 border-b border-neutral-700 flex justify-between items-center">
          <h1 className="text-xl font-bold text-green-400">💹 Stifyy Trading</h1>
          <span className="text-sm text-neutral-400">Simulare bursă & crypto</span>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
