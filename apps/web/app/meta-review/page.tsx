import Link from "next/link";
import { MediaReview } from "./review";
import "../admin/admin.css";
export const metadata = {
  title: "Media Buyer — Démonstration Meta",
  robots: { index: false, follow: false },
  alternates: { canonical: "/meta-review" },
};
export default function Page() {
  return (
    <main className="admin-app" lang="fr" dir="ltr" style={{ padding: "clamp(12px,3vw,36px)" }}>
      <div style={{ maxWidth: 1200, margin: "0 auto" }}>
        <h1 style={{ fontSize: "clamp(24px,4vw,36px)" }}>
          Media Buyer — Espace de démonstration Meta
        </h1>
        <p>
          Aucun identifiant n’est nécessaire. Cette démonstration publique utilise exclusivement des
          données fictives ; elle n’ouvre pas l’administration du marchand.
        </p>
        <p>
          Les exemples sont figés du 22 au 28 novembre 2026, avec des données le 24. Les dépenses
          réellement importées par l’administrateur viennent de l’API officielle Meta ; cette
          démonstration simule les réponses et ne prouve pas l’accès à cette API.
        </p>
        <p>
          <Link href="/privacy/media-buyer">Confidentialité du module</Link> ·{" "}
          <Link href="/data-deletion">Demander une suppression</Link>
        </p>
        <MediaReview />
      </div>
    </main>
  );
}
