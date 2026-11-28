import Link from "next/link";
import { publicBranding } from "@/lib/server-api";
export const metadata = {
  title: "Confidentialité Media Buyer",
  alternates: { canonical: "/privacy/media-buyer" },
};
export default async function Page() {
  const brand = await publicBranding();
  return (
    <section className="page-shell policy-page max-w-3xl space-y-6" lang="fr" dir="ltr">
      <p>{brand.name} · Informations techniques · Mise à jour du 28 novembre 2026</p>
      <h1 className="text-3xl">Confidentialité — Media Buyer et données Meta</h1>
      <p>
        Cette notice décrit le module de reporting de {brand.name}. Elle complète la{" "}
        <Link href="/privacy">politique de la boutique</Link>. Les coordonnées publiques de l’équipe
        sont sur la <Link href="/contact">page de contact</Link>. Elle n’atteste ni un statut
        juridique ni une vérification de l’entreprise par Meta.
      </p>
      <h2>À quoi sert le module ?</h2>
      <p>
        Les personnes autorisées comparent les dépenses Facebook et Instagram aux résultats des
        commandes de la boutique. Le rapport est réservé aux administrateurs et aux collaborateurs
        ayant la permission Media Buyer. Les suggestions n’effectuent aucune modification des
        publicités ou des budgets.
      </p>
      <h2>Données lues dans Meta</h2>
      <p>
        Avec l’autorisation du responsable du compte publicitaire, l’API officielle est consultée
        avec ads_read : identifiant et nom du compte, devise, fuseau, identifiants et noms des
        campagnes, ensembles et publicités, dépenses quotidiennes par publicité. Aucun profil
        Facebook personnel n’est utilisé pour se connecter au dashboard. Le module ne demande pas
        ads_management.
      </p>
      <h2>Attribution des commandes et consentement</h2>
      <p>
        Après consentement au suivi publicitaire, les paramètres du dernier lien publicitaire sont
        conservés au maximum 30 jours dans le même navigateur. Une visite directe ne prolonge pas ce
        délai. Le refus ou le retrait du consentement efface le lien local et empêche sa
        transmission. L’achat reste possible sans ce suivi. L’attribution enregistrée avec une
        commande expire 90 jours après sa création ; son nettoyage est contrôlé périodiquement par
        le serveur.
      </p>
      <p>
        Le choix de consentement propre à l’attribution n’est plus considéré comme valide après 180
        jours. L’expiration du lien publicitaire est contrôlée lors des visites ; des traces locales
        peuvent subsister dans un navigateur inactif jusqu’à une nouvelle visite ou à l’effacement
        des données du site dans ses réglages.
      </p>
      <p>
        Les rapports rapprochent les identifiants publicitaires des issues des commandes, sous forme
        agrégée. Le module de reporting ne transmet pas à Meta le nom, le téléphone ou l’adresse des
        clientes. Les commandes sans source fiable restent de source inconnue. Le Pixel, s’il est
        activé, est une intégration distincte décrite dans la politique de la boutique.
      </p>
      <h2>Accès, sécurité et conservation</h2>
      <p>
        Le jeton d’accès est chiffré côté serveur et n’est pas renvoyé au navigateur. La connexion
        ou la suppression nécessite une nouvelle vérification du mot de passe administrateur et de
        la double authentification si elle est activée. L’hébergement de la boutique traite les
        données nécessaires au fonctionnement du service ; cette notice ne prétend pas qu’aucun
        prestataire n’y intervient.
      </p>
      <p>
        Les rapports et dimensions publicitaires importés n’ont actuellement pas de durée de purge
        automatique. Ils restent conservés jusqu’à leur suppression administrative. Déconnecter le
        compte retire le jeton et arrête les imports ; les rapports restent présents. La suppression
        des rapports du compte actuellement relié est une action distincte, réservée à
        l’administrateur et tracée avec une référence, une date et son auteur.
      </p>
      <h2>Demander une suppression ou une correction</h2>
      <p>
        Suivez les <Link href="/data-deletion">instructions de suppression des données Meta</Link>.
        Aucun jeton, mot de passe ou code de sécurité n’est nécessaire dans une demande. L’équipe
        vérifie l’autorité du demandeur et lui précise le périmètre traité. Les sauvegardes et
        exports peuvent contenir des copies antérieures ; leur traitement doit être vérifié
        séparément avant d’annoncer une suppression complète. Une restauration nécessite de
        réappliquer les demandes déjà traitées.
      </p>
      <h2>Démonstration pour l’examinateur</h2>
      <p>
        L’<Link href="/meta-review">espace de démonstration</Link> est public, sans compte
        utilisateur et sans données de production. Ses chiffres sont fictifs. Il ne donne accès à
        aucun jeton ni compte publicitaire réel.
      </p>
      <Link className="btn-primary" href="/contact">
        Contacter l’équipe
      </Link>
    </section>
  );
}
