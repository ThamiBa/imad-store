import Link from "next/link";
import { publicBranding } from "@/lib/server-api";
export const metadata = {
  title: "Suppression des données Meta",
  alternates: { canonical: "/data-deletion" },
};
export default async function Page() {
  const brand = await publicBranding();
  return (
    <section className="page-shell policy-page max-w-3xl space-y-6" lang="fr" dir="ltr">
      <p>{brand.name} · Données Meta / Media Buyer</p>
      <h1 className="text-3xl">Demander la suppression de vos données</h1>
      <p>
        Cette page explique comment demander la suppression des données liées au reporting
        publicitaire. Elle ne déclenche aucune suppression anonyme sur simple numéro de compte.
      </p>
      <ol className="policy-steps">
        <li>
          Contactez l’équipe par les coordonnées publiées sur{" "}
          <Link href="/contact">notre page de contact</Link>, avec l’objet « Données Meta / Media
          Buyer ».
        </li>
        <li>
          Indiquez l’identifiant du compte publicitaire concerné et votre lien avec ce compte. Pour
          une demande concernant une commande, indiquez seulement sa référence et le moyen de
          contact déjà utilisé auprès du magasin.
        </li>
        <li>
          N’envoyez aucun jeton Meta, mot de passe, code Authenticator, code de secours ou document
          d’identité par un canal public. L’équipe vérifiera votre autorité par un canal déjà connu
          avant toute transmission ou suppression.
        </li>
        <li>
          L’équipe précisera le périmètre, les éventuelles données conservées et les étapes
          nécessaires. Une suppression administrative génère une référence que l’équipe peut vous
          communiquer avec le résultat. Pour connaître l’avancement, reprenez le même échange
          vérifié et cette référence.
        </li>
      </ol>
      <h2>Quelles données peuvent être concernées ?</h2>
      <p>
        Le jeton conservé par la boutique, les informations du compte, les dimensions publicitaires
        et les dépenses quotidiennes importées. L’outil administrateur supprime les rapports du
        compte actuellement relié et efface aussi les attributions de commandes rapprochées des
        publicités supprimées. Il invalide les imports en cours. Les autres comptes ou attributions
        non rapprochées demandent un examen séparé.
      </p>
      <p>
        Les commandes, paiements, stocks et colis ne sont pas supprimés par cet outil. Une demande
        relative aux données personnelles d’une commande est examinée séparément, avec les
        obligations applicables. La trace minimale de l’opération conserve une référence, une date,
        l’administrateur et le compte concerné, sans copie du jeton ni des rapports.
      </p>
      <h2>Déconnexion, révocation et copies</h2>
      <p>
        La déconnexion seule retire le jeton de la boutique mais conserve les rapports. Supprimer
        les rapports est distinct de la révocation du jeton dans Meta. Les sauvegardes et exports
        doivent être examinés séparément ; aucune suppression complète de ces copies n’est affirmée
        avant vérification. Avant une restauration, l’équipe doit réappliquer les demandes déjà
        exécutées. Pour effacer le lien publicitaire sur votre navigateur, retirez aussi le
        consentement depuis les choix publicitaires de la boutique.
      </p>
      <p>
        Media Buyer n’utilise pas Facebook Login. Cette page fournit des instructions de demande ;
        elle n’est pas un callback automatique Meta.
      </p>
      <p>
        <Link href="/privacy/media-buyer">Lire la notice de confidentialité Media Buyer</Link>
      </p>
      <Link className="btn-primary" href="/contact">
        Contacter l’équipe pour une demande
      </Link>
    </section>
  );
}
